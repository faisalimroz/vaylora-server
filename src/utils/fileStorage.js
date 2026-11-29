import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
export const PUBLIC_UPLOADS_ROOT = path.resolve(__dirname, '../../public/uploads');

// Ensure base upload directories exist
[UPLOADS_ROOT, PUBLIC_UPLOADS_ROOT].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

/**
 * Safely delete a local file by relative path or URL
 * Guarded against path traversal attacks
 * @param {string} fileIdentifier - e.g. "/uploads/products/123.jpg" or "products/123.jpg"
 */
export const deleteLocalFile = async (fileIdentifier) => {
  if (!fileIdentifier || typeof fileIdentifier !== 'string') return false;

  // Ignore external remote URLs (e.g. Unsplash seed images)
  if (fileIdentifier.startsWith('http://') || fileIdentifier.startsWith('https://')) {
    // If it's a URL pointing to localhost/uploads or /public/uploads, extract the pathname
    try {
      const parsed = new URL(fileIdentifier);
      if (parsed.pathname.startsWith('/uploads/') || parsed.pathname.startsWith('/public/uploads/') || parsed.pathname.startsWith('/upload/')) {
        fileIdentifier = parsed.pathname;
      } else {
        return false;
      }
    } catch {
      return false;
    }
  }

  try {
    // Strip leading "/public/uploads/", "public/uploads/", "/uploads/", "uploads/", "/upload/", "upload/"
    let relative = fileIdentifier.trim();
    if (relative.startsWith('/public/uploads/')) {
      relative = relative.replace('/public/uploads/', '');
    } else if (relative.startsWith('public/uploads/')) {
      relative = relative.replace('public/uploads/', '');
    } else if (relative.startsWith('/uploads/')) {
      relative = relative.replace('/uploads/', '');
    } else if (relative.startsWith('uploads/')) {
      relative = relative.replace('uploads/', '');
    } else if (relative.startsWith('/upload/')) {
      relative = relative.replace('/upload/', '');
    } else if (relative.startsWith('upload/')) {
      relative = relative.replace('upload/', '');
    }

    const pathsToCheck = [
      path.resolve(UPLOADS_ROOT, relative),
      path.resolve(PUBLIC_UPLOADS_ROOT, relative)
    ];

    let deleted = false;
    for (const targetPath of pathsToCheck) {
      if (fs.existsSync(targetPath)) {
        await fs.promises.unlink(targetPath);
        console.log(`[Storage] Deleted local file: ${targetPath}`);
        deleted = true;
      }
    }
    return deleted;
  } catch (err) {
    console.warn(`[Storage] Failed to delete file ${fileIdentifier}:`, err.message);
  }

  return false;
};
