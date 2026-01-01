import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import pgPromise from 'pg-promise';

dotenv.config();
const app = express();

// Database
const pgp = pgPromise();
const db = pgp({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
});

// Middlewares
app.use(helmet());
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// Debug logger (Express middleware that logs incoming HTTP requests) 
app.use((req, res, next) => {
  console.log(req.method, req.url); // Logs the HTTP method and the URL of the request
  console.log('BODY:', req.body); // Logs the request body (if any)
  next();  // Passes control to the next middleware/route
});

// DB test
db.one('SELECT 1') //SELECT 1 is just a simple SQL query that always returns 1
  .then(() => console.log(' Database connection successful'))
  .catch(err => console.error('Database connection failed', err));

// Base route
app.get('/', (req, res) => {
  res.send('Welcome to Debby API');
});

// Offensive words
const offensiveWords = ['fuck', 'shit', 'bastard', 'idiot'];

const containsOffensiveWords = text =>
  offensiveWords.some(word => text.toLowerCase().includes(word));//The some method checks if at least one element in the array satisfies the condition.

// Publish post
app.put('/posts/:id/publish', async (req, res, next) => {
  try {
    const { id } = req.params;

    const post = await db.oneOrNone(
      'SELECT content FROM blog_posts WHERE id = $1',
      [id]
    );

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (containsOffensiveWords(post.content)) {
      return res.status(400).json({
        message: 'Post contains offensive words and cannot be published'
      });
    }

    await db.none(
      "UPDATE blog_posts SET status = 'published' WHERE id = $1",
      [id]
    );

    res.json({ message: 'Post published successfully' });
  } catch (err) {
    next(err);
  }
});

// Create author
app.post('/authors', async (req, res, next) => {
  try {
    if (!req.body) {
      return res.status(400).json({
        message: 'Request body is missing'
      });
    }

    const { full_name, email } = req.body;

    if (!full_name || !email) {
      return res.status(400).json({
        message: 'full_name and email are required'
      });
    }

    const author = await db.one(
      `INSERT INTO authors (full_name, email)
       VALUES ($1, $2)
       RETURNING *`,
      [full_name, email]
    );

    res.status(201).json(author);
  } catch (err) {
    next(err);
  }
});


// Update author
app.put('/authors/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { full_name, email } = req.body;

    const author = await db.oneOrNone(
      `UPDATE authors
       SET full_name = $1, email = $2
       WHERE id = $3
       RETURNING *`,
      [full_name, email, id]
    );

    if (!author) {
      return res.status(404).json({ message: 'Author not found' });
    }

    res.json(author);
  } catch (err) {
    next(err);
  }
});

// Update author status
app.patch('/authors/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowed = ['active', 'suspended', 'deactivated'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const author = await db.oneOrNone(
      `UPDATE authors SET status = $1 WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );

    if (!author) {
      return res.status(404).json({ message: 'Author not found' });
    }

    res.json(author);
  } catch (err) {
    next(err);
  }
});

// Categories
app.post('/categories', async (req, res, next) => {
  try {
    const { name } = req.body;
    const category = await db.one(
      'INSERT INTO categories (name) VALUES ($1) RETURNING *',
      [name]
    );
    res.status(201).json(category);
  } catch (err) {
    next(err);
  }
});

app.delete('/categories/:id', async (req, res, next) => {
  try {
    const category = await db.oneOrNone(
      'UPDATE categories SET is_deleted = true WHERE id = $1 RETURNING *',
      [req.params.id]
    );

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json({ message: 'Category soft deleted' });
  } catch (err) {
    next(err);
  }
});






// Error handler

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
