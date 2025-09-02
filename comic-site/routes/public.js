import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataPath = path.join(__dirname, '..', 'data', 'comics.json');

const router = express.Router();

async function readComics() {
  try { return await fs.readJson(dataPath); } catch { return []; }
}

router.get('/', async (req, res) => {
  const comics = await readComics();
  res.render('index', { title: 'Comics', comics });
});

router.get('/comic/:id', async (req, res) => {
  const comics = await readComics();
  const comic = comics.find(c => c.id === req.params.id);
  if (!comic) return res.status(404).render('404', { title: 'Not Found' });
  res.render('comic', { title: comic.title, comic });
});

router.get('/read/:id/:chapterId/:pageIndex?', async (req, res) => {
  const { id, chapterId } = req.params;
  const pageIndex = parseInt(req.params.pageIndex || '0', 10);
  const comics = await readComics();
  const comic = comics.find(c => c.id === id);
  if (!comic) return res.status(404).render('404', { title: 'Not Found' });
  const chapter = (comic.chapters || []).find(ch => ch.id === chapterId);
  if (!chapter) return res.status(404).render('404', { title: 'Not Found' });
  const pages = chapter.pages || [];
  if (pageIndex < 0 || pageIndex >= pages.length) return res.status(404).render('404', { title: 'Not Found' });
  res.render('reader', { title: `${comic.title} - ${chapter.title}`, comic, chapter, pageIndex, totalPages: pages.length });
});

export default router;

