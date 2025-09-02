import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import fs from 'fs-extra';

import publicRouter from './routes/public.js';
import adminRouter from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure needed directories and files exist
await fs.ensureDir(path.join(__dirname, 'uploads/covers'));
await fs.ensureDir(path.join(__dirname, 'uploads/pages'));
await fs.ensureDir(path.join(__dirname, 'data'));
await fs.ensureFile(path.join(__dirname, 'data/comics.json'));
await fs.ensureFile(path.join(__dirname, 'data/users.json'));

// Initialize files if empty
const initJson = async (file, initial) => {
  try {
    const stat = await fs.stat(file);
    if (stat.size === 0) {
      await fs.writeJson(file, initial, { spaces: 2 });
    }
  } catch (e) {
    await fs.writeJson(file, initial, { spaces: 2 });
  }
};
await initJson(path.join(__dirname, 'data/comics.json'), []);
await initJson(path.join(__dirname, 'data/users.json'), []);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/', publicRouter);
app.use('/admin', adminRouter);

app.use((req, res) => {
  res.status(404).render('404', { title: 'Not Found' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
