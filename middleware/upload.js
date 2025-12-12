const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create upload directories if they don't exist
const createUploadDirectories = () => {
  const directories = [
    'uploads/',
    'uploads/profiles/',
    'uploads/verification/',
    'uploads/posts/'
  ];

  directories.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`Created directory: ${dir}`);
    }
  });
};

// Call this function to create directories
createUploadDirectories();

// Storage configuration for profile pictures
const profileStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/profiles/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    // Keep original filename safe
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '-').toLowerCase();
    cb(null, 'profile-' + uniqueSuffix + path.extname(safeName));
  }
});

// Storage configuration for verification images
const verificationStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/verification/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '-').toLowerCase();
    cb(null, 'verification-' + uniqueSuffix + path.extname(safeName));
  }
});

// Storage configuration for post images
const postStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/posts/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '-').toLowerCase();
    cb(null, 'post-' + uniqueSuffix + path.extname(safeName));
  }
});

// Generic storage (for backward compatibility)
const genericStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '-').toLowerCase();
    cb(null, 'file-' + uniqueSuffix + path.extname(safeName));
  }
});

// File filter for images only
const imageFileFilter = (req, file, cb) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/jpg'];
  
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed! (JPEG, PNG, GIF, WebP)'), false);
  }
};

// File filter with more lenient options
const lenientFileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

// Create multer instances with different configurations
const upload = multer({
  storage: profileStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit for profile pictures
  }
});

const uploadVerification = multer({
  storage: verificationStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit for verification images
  }
});

const uploadPost = multer({
  storage: postStorage,
  fileFilter: lenientFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit for post images
  }
});

const uploadGeneric = multer({
  storage: genericStorage,
  fileFilter: lenientFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Middleware to handle upload errors
const handleUploadError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    // A Multer error occurred when uploading
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File too large. Maximum size is 5MB for profiles, 10MB for posts.'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: 'Too many files uploaded.'
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: 'Unexpected file field.'
      });
    }
    return res.status(400).json({
      success: false,
      error: `Upload error: ${err.message}`
    });
  } else if (err) {
    // An unknown error occurred
    return res.status(400).json({
      success: false,
      error: err.message || 'File upload failed'
    });
  }
  next();
};

// Helper function to get file URL
const getFileUrl = (filename, type = 'profile') => {
  if (!filename) return null;
  
  // If already a full URL, return as is
  if (filename.startsWith('http')) return filename;
  
  // Determine the correct path based on type
  let pathPrefix = '/uploads/';
  if (filename.includes('profiles/')) {
    pathPrefix = '/uploads/profiles/';
  } else if (filename.includes('verification/')) {
    pathPrefix = '/uploads/verification/';
  } else if (filename.includes('posts/')) {
    pathPrefix = '/uploads/posts/';
  }
  
  // Extract just the filename if full path is given
  const justFilename = filename.split('/').pop();
  return `${pathPrefix}${justFilename}`;
};

// Clean up old files middleware (optional)
const cleanupOldFiles = async (daysOld = 30) => {
  const directories = ['uploads/profiles/', 'uploads/verification/', 'uploads/posts/', 'uploads/'];
  
  directories.forEach(dir => {
    if (fs.existsSync(dir)) {
      fs.readdir(dir, (err, files) => {
        if (err) return;
        
        const now = Date.now();
        const cutoff = daysOld * 24 * 60 * 60 * 1000; // days in milliseconds
        
        files.forEach(file => {
          const filePath = path.join(dir, file);
          fs.stat(filePath, (err, stats) => {
            if (err) return;
            
            if (now - stats.mtimeMs > cutoff) {
              fs.unlink(filePath, err => {
                if (!err) {
                  console.log(`Cleaned up old file: ${filePath}`);
                }
              });
            }
          });
        });
      });
    }
  });
};

// Run cleanup once a day (optional)
setInterval(() => {
  cleanupOldFiles(30); // Clean files older than 30 days
}, 24 * 60 * 60 * 1000); // Run daily

module.exports = {
  upload,           // For profile pictures
  uploadVerification, // For face verification images
  uploadPost,       // For post images
  uploadGeneric,    // Generic upload (backward compatibility)
  handleUploadError, // Error handling middleware
  getFileUrl        // Helper to get file URLs
};