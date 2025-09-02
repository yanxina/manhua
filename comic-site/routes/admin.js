import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataPath = path.join(__dirname, '..', 'data', 'comics.json');
const usersPath = path.join(__dirname, '..', 'data', 'users.json');
const JWT_SECRET = process.env.JWT_SECRET || 'devsecret';

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (file.fieldname === 'cover') cb(null, path.join(__dirname, '..', 'uploads', 'covers'));
    else cb(null, path.join(__dirname, '..', 'uploads', 'pages'));
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

const router = express.Router();

function authMiddleware(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.redirect('/admin/login');
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    res.clearCookie('token');
    return res.redirect('/admin/login');
  }
}

async function readComics() { try { return await fs.readJson(dataPath); } catch { return []; } }
async function writeComics(data) { return fs.writeJson(dataPath, data, { spaces: 2 }); }
async function readUsers() { try { return await fs.readJson(usersPath); } catch { return []; } }
async function writeUsers(data) { return fs.writeJson(usersPath, data, { spaces: 2 }); }

router.get('/login', (req, res) => {
  res.render('admin/login', { title: 'Admin Login', error: null });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const users = await readUsers();
  const user = users.find(u => u.username === username);
  if (!user) return res.render('admin/login', { title: 'Admin Login', error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.passwordHash || '');
  if (!ok) return res.render('admin/login', { title: 'Admin Login', error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax' });
  res.redirect('/admin');
});

router.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.redirect('/admin/login');
});

router.get('/', authMiddleware, async (req, res) => {
  const comics = await readComics();
  res.render('admin/dashboard', { title: 'Dashboard', comics });
});

router.get('/new', authMiddleware, (req, res) => {
  res.render('admin/new-comic', { title: 'New Comic' });
});

router.post('/new', authMiddleware, upload.single('cover'), async (req, res) => {
  const { title, author, description } = req.body;
  const coverUrl = req.file ? `/uploads/covers/${req.file.filename}` : '';
  const comics = await readComics();
  const comic = { id: uuidv4(), title, author, description, coverUrl, chapters: [] };
  comics.push(comic);
  await writeComics(comics);
  res.redirect('/admin');
});

router.get('/edit/:id', authMiddleware, async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  res.render('admin/edit-comic', { title: 'Edit Comic', comic });
});

router.post('/edit/:id', authMiddleware, upload.single('cover'), async (req, res) => {
  const { title, author, description } = req.body;
  const comics = await readComics();
  const idx = comics.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.redirect('/admin');
  if (req.file) comics[idx].coverUrl = `/uploads/covers/${req.file.filename}`;
  comics[idx].title = title;
  comics[idx].author = author;
  comics[idx].description = description;
  await writeComics(comics);
  res.redirect('/admin');
});

router.post('/delete/:id', authMiddleware, async (req, res) => {
  let comics = await readComics();
  comics = comics.filter(c => c.id !== req.params.id);
  await writeComics(comics);
  res.redirect('/admin');
});

router.get('/:id/chapters/new', authMiddleware, async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  res.render('admin/new-chapter', { title: 'New Chapter', comic });
});

router.post('/:id/chapters/new', authMiddleware, async (req, res) => {
  const { title } = req.body;
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  comic.chapters.push({ id: uuidv4(), title, pages: [] });
  await writeComics(comics);
  res.redirect('/admin');
});

router.get('/:id/chapters/:chapterId', authMiddleware, async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  const chapter = comic.chapters.find(ch => ch.id === req.params.chapterId);
  if (!chapter) return res.redirect('/admin');
  res.render('admin/chapter', { title: 'Manage Chapter', comic, chapter });
});

router.post('/:id/chapters/:chapterId/delete', authMiddleware, async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  comic.chapters = comic.chapters.filter(ch => ch.id !== req.params.chapterId);
  await writeComics(comics);
  res.redirect('/admin');
});

router.post('/:id/chapters/:chapterId/upload', authMiddleware, upload.array('pages', 100), async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.redirect('/admin');
  const chapter = comic.chapters.find(ch => ch.id === req.params.chapterId);
  if (!chapter) return res.redirect('/admin');
  const newPages = (req.files || []).map(f => `/uploads/pages/${f.filename}`);
  chapter.pages.push(...newPages);
  await writeComics(comics);
  res.redirect(`/admin/${comic.id}/chapters/${chapter.id}`);
});

router.post('/seed-admin', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const users = await readUsers();
  if (users.find(u => u.username === username)) return res.json({ ok: true });
  const passwordHash = await bcrypt.hash(password, 10);
  users.push({ id: uuidv4(), username, passwordHash });
  await writeUsers(users);
  res.json({ ok: true });
});

export default router;

