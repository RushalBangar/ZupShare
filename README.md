# ZupShare

**Share college practicals and files without logging into your personal accounts on shared lab PCs.**

🌐 **Live App:** [https://zupshare-6896a.web.app/](https://zupshare-6896a.web.app/)

---

## Why ZupShare?
Students often need to transfer lab practicals, code, or PDFs on shared college computers—without wanting to sign into personal WhatsApp Web or Gmail. **ZupShare** solves this with two dedicated spaces:

- **Public Hub (Zero Login):** Upload, browse, and download practicals up to 5 MB instantly without creating an account.
- **Private Safe Space (Isolated per User):** Sign in with Firebase Authentication to keep your personal practicals and notes strictly private.

## Features
- **In-Browser Preview:** View source code (`.c`, `.cpp`, `.py`, `.java`, `.sql`, `.js`, `.html`, `.txt`) with one-click **Copy Code**, plus PDFs, images, videos, and Office documents (`.docx`, `.xlsx`, `.pptx`).
- **QR Code Sharing:** Scan a generated QR code to jump files between your phone and a lab desktop in seconds.
- **Batch Upload & Folder Organization:** Drag and drop multiple files, sort by newest/name/size, and switch between Grid and List views.
- **Dark & Light Mode:** Frosted glassmorphism UI with persistent theme switching.
- **Admin Controls:** View all files, bulk-delete, and monitor storage usage.

## Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Framer Motion
- **Auth & Database:** Firebase Authentication & Cloud Firestore
- **Backend & Storage:** Node.js / Express (Render) + Google Drive API
- **Hosting:** Firebase Hosting
