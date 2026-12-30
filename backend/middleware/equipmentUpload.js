const multer = require('multer');
const path = require('path');

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

const fileFilter = (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (
        !allowedTypes.includes(file.mimetype) ||
        !allowedExtensions.includes(extension)
    ) {
        return callback(
            new Error('Only JPG, PNG, and WEBP images are allowed.')
        );
    }

    callback(null, true);
};

const equipmentUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1
    }
});

module.exports = equipmentUpload;