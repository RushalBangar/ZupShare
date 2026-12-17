import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { Readable } from 'stream';
import { google } from 'googleapis';
import admin from 'firebase-admin';

const app = express();
const PORT = process.env.PORT || 10000;
const MAX_FILE_SIZE_BYTES = Number(process.env.MAX_FILE_SIZE_BYTES || 5 * 1024 * 1024);

// ─── Firebase Admin Setup ───────────────────────────────────────────────────
if (!admin.apps.length) {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  } else {
    admin.initializeApp();
  }
}

const db = admin.firestore();

// ─── Google Drive OAuth Setup ───────────────────────────────────────────────
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET
);
oauth2Client.setCredentials({
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
});
const drive = google.drive({ version: 'v3', auth: oauth2Client });

// ─── Middleware ─────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

function isAdmin(user) {
  if (!user) return false;
  if (process.env.ADMIN_UID && user.uid === process.env.ADMIN_UID) return true;
  if (process.env.ADMIN_EMAIL && user.email && user.email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  return false;
}

async function getOptionalUser(req) {
  const authHeader = req.headers.authorization || '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;
  if (!token) return null;
  try {
    return await admin.auth().verifyIdToken(token);
  } catch {
    return null;
  }
}

async function requireAuth(req, res, next) {
  const user = await getOptionalUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: valid Firebase token required' });
  }
  req.user = user;
  next();
}

async function requireAdmin(req, res, next) {
  const user = await getOptionalUser(req);
  if (!user || !isAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: admin access required' });
  }
  req.user = user;
  next();
}

function normalizeFolderPath(rawPath) {
  return String(rawPath || '')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('/');
}

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'zupshare-backend' });
});

// Upload a file to central Google Drive & record metadata in Firestore
app.post('/api/files/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const space = req.body.space === 'private' ? 'private' : 'public';
    const user = await getOptionalUser(req);

    if (space === 'private' && !user) {
      return res.status(401).json({ error: 'Sign in required to upload to Private Space' });
    }

    const folderPath = normalizeFolderPath(req.body.folderPath);
    const originalName = req.file.originalname;
    const fullPath = folderPath ? `${folderPath}/${originalName}` : originalName;

    const driveRes = await drive.files.create({
      requestBody: {
        name: `${Date.now()}_${originalName}`,
        parents: process.env.DRIVE_ROOT_FOLDER_ID ? [process.env.DRIVE_ROOT_FOLDER_ID] : undefined,
      },
      media: {
        mimeType: req.file.mimetype || 'application/octet-stream',
        body: Readable.from(req.file.buffer),
      },
      fields: 'id, name, size, mimeType',
    });

    const docData = {
      name: originalName,
      fullPath,
      folderPath,
      isFolder: false,
      size: req.file.size,
      mimeType: req.file.mimetype || 'application/octet-stream',
      driveFileId: driveRes.data.id,
      space,
      ownerUid: user ? user.uid : 'anonymous',
      ownerEmail: user?.email || null,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const docRef = await db.collection('files').add(docData);
    return res.status(201).json({ id: docRef.id, ...docData });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ error: err.message || 'Upload failed' });
  }
});

// Create a virtual folder in Firestore
app.post('/api/folders', async (req, res) => {
  try {
    const space = req.body.space === 'private' ? 'private' : 'public';
    const user = await getOptionalUser(req);

    if (space === 'private' && !user) {
      return res.status(401).json({ error: 'Sign in required to create folders in Private Space' });
    }

    const folderName = String(req.body.name || '').trim().replace(/[/\\]/g, '');
    if (!folderName) {
      return res.status(400).json({ error: 'Folder name is required' });
    }

    const parentPath = normalizeFolderPath(req.body.folderPath);
    const fullPath = parentPath ? `${parentPath}/${folderName}` : folderName;

    const docData = {
      name: folderName,
      fullPath,
      folderPath: parentPath,
      isFolder: true,
      size: 0,
      mimeType: 'inode/directory',
      driveFileId: null,
      space,
      ownerUid: user ? user.uid : 'anonymous',
      ownerEmail: user?.email || null,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const docRef = await db.collection('files').add(docData);
    return res.status(201).json({ id: docRef.id, ...docData });
  } catch (err) {
    console.error('Create folder error:', err);
    return res.status(500).json({ error: err.message || 'Failed to create folder' });
  }
});

// Stream/download a file from Google Drive (checks privacy & ownership)
app.get('/api/files/:docId/download', async (req, res) => {
  try {
    const docSnap = await db.collection('files').doc(req.params.docId).get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: 'File not found' });
    }

    const fileDoc = docSnap.data();
    if (fileDoc.isFolder || !fileDoc.driveFileId) {
      return res.status(400).json({ error: 'Cannot download a folder' });
    }

    if (fileDoc.space === 'private') {
      const user = await getOptionalUser(req);
      if (!user || (fileDoc.ownerUid !== user.uid && !isAdmin(user))) {
        return res.status(403).json({ error: 'Forbidden: you do not have access to this private file' });
      }
    }

    const driveStream = await drive.files.get(
      { fileId: fileDoc.driveFileId, alt: 'media' },
      { responseType: 'stream' }
    );

    const isDownload = req.query.download === '1';
    res.setHeader('Content-Type', fileDoc.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${encodeURIComponent(fileDoc.name)}"`
    );

    driveStream.data.on('error', (streamErr) => {
      console.error('Drive stream error:', streamErr);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream file from Drive' });
      }
    });

    driveStream.data.pipe(res);
  } catch (err) {
    console.error('Download error:', err);
    return res.status(500).json({ error: err.message || 'Download failed' });
  }
});

// Rename a file or folder (owner or admin only)
app.patch('/api/files/:docId', requireAuth, async (req, res) => {
  try {
    const docRef = db.collection('files').doc(req.params.docId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: 'File not found' });
    }

    const fileDoc = docSnap.data();
    if (fileDoc.ownerUid !== req.user.uid && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden: only the owner or admin can rename this item' });
    }

    const newName = String(req.body.name || '').trim().replace(/[/\\]/g, '');
    if (!newName) {
      return res.status(400).json({ error: 'New name is required' });
    }

    const oldFullPath = fileDoc.fullPath;
    const newFullPath = fileDoc.folderPath ? `${fileDoc.folderPath}/${newName}` : newName;

    if (!fileDoc.isFolder && fileDoc.driveFileId) {
      try {
        await drive.files.update({
          fileId: fileDoc.driveFileId,
          requestBody: { name: `${Date.now()}_${newName}` },
        });
      } catch (driveErr) {
        if (driveErr?.code !== 404) throw driveErr;
      }
    }

    await docRef.update({ name: newName, fullPath: newFullPath });

    // Update nested children paths if renaming a folder
    if (fileDoc.isFolder && oldFullPath && oldFullPath !== newFullPath) {
      const snap = await db.collection('files').where('space', '==', fileDoc.space).get();
      const batch = db.batch();
      let updates = 0;
      snap.forEach((child) => {
        const c = child.data();
        if (c.folderPath === oldFullPath || (c.folderPath && c.folderPath.startsWith(`${oldFullPath}/`))) {
          const updatedFolderPath = newFullPath + c.folderPath.slice(oldFullPath.length);
          const updatedFullPath = updatedFolderPath ? `${updatedFolderPath}/${c.name}` : c.name;
          batch.update(child.ref, { folderPath: updatedFolderPath, fullPath: updatedFullPath });
          updates++;
        }
      });
      if (updates > 0) await batch.commit();
    }

    return res.json({ renamed: true, id: req.params.docId, name: newName, fullPath: newFullPath });
  } catch (err) {
    console.error('Rename error:', err);
    return res.status(500).json({ error: err.message || 'Rename failed' });
  }
});

// Delete a file or folder recursively (owner or admin only)
app.delete('/api/files/:docId', requireAuth, async (req, res) => {
  try {
    const docRef = db.collection('files').doc(req.params.docId);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: 'File not found' });
    }

    const fileDoc = docSnap.data();
    if (fileDoc.ownerUid !== req.user.uid && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden: only the owner or admin can delete this file' });
    }

    if (fileDoc.isFolder && fileDoc.fullPath) {
      const snap = await db.collection('files').where('space', '==', fileDoc.space).get();
      const batch = db.batch();
      for (const child of snap.docs) {
        const c = child.data();
        if (c.folderPath === fileDoc.fullPath || (c.folderPath && c.folderPath.startsWith(`${fileDoc.fullPath}/`))) {
          if (!c.isFolder && c.driveFileId) {
            try {
              await drive.files.delete({ fileId: c.driveFileId });
            } catch (driveErr) {
              if (driveErr?.code !== 404) throw driveErr;
            }
          }
          batch.delete(child.ref);
        }
      }
      batch.delete(docRef);
      await batch.commit();
      return res.json({ deleted: true, id: req.params.docId });
    }

    if (!fileDoc.isFolder && fileDoc.driveFileId) {
      try {
        await drive.files.delete({ fileId: fileDoc.driveFileId });
      } catch (driveErr) {
        if (driveErr?.code !== 404) {
          throw driveErr;
        }
      }
    }

    await docRef.delete();
    return res.json({ deleted: true, id: req.params.docId });
  } catch (err) {
    console.error('Delete error:', err);
    return res.status(500).json({ error: err.message || 'Delete failed' });
  }
});

// Admin: list all files across public & private spaces
app.get('/api/admin/files', requireAdmin, async (_req, res) => {
  try {
    const snapshot = await db.collection('files').orderBy('createdAt', 'desc').limit(500).get();
    const files = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    return res.json({ files });
  } catch (err) {
    console.error('Admin list error:', err);
    return res.status(500).json({ error: err.message || 'Failed to list files' });
  }
});

// Admin: get Google Drive storage quota & Firestore file count
app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
  try {
    const about = await drive.about.get({ fields: 'storageQuota, user' });
    const countSnap = await db.collection('files').where('isFolder', '==', false).count().get();
    return res.json({
      storageQuota: about.data.storageQuota,
      driveUser: about.data.user,
      totalFiles: countSnap.data().count,
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    return res.status(500).json({ error: err.message || 'Failed to fetch Drive stats' });
  }
});

// Multer file-size error handler
app.use((err, _req, res, next) => {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: `File too large. Max allowed size is ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`,
    });
  }
  next(err);
});

app.listen(PORT, () => {
  console.log(`ZupShare backend listening on port ${PORT}`);
});
