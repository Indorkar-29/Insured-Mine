const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { runImport } = require('../services/runImport');
const { HttpError } = require('../utils/http');

const ALLOWED = new Set(['.csv', '.xlsx']);
const extensionOf = (file) => path.extname(file.originalname).toLowerCase();

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => {
    if (ALLOWED.has(extensionOf(file))) done(null, true);
    else done(new HttpError(400, 'Only .csv and .xlsx files are allowed'));
  },
});

const router = express.Router();
let importing = false; // one import at a time avoids two workers upserting the same keys

router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach the file in the form-data field "file"');
  try {
    if (importing) throw new HttpError(409, 'Another import is running. Try again shortly');
    importing = true;
    try {
      const summary = await runImport(req.file.path, extensionOf(req.file));
      res.status(201).json(summary);
    } finally {
      importing = false;
    }
  } finally {
    await fs.rm(req.file.path, { force: true });
  }
});

module.exports = router;
