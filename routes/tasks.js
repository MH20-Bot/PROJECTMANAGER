const router = require('express').Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

router.post('/', auth, async (req, res) => {
  try {
    const { board_id, title, description, assigned_to, priority, due_date } = req.body;
    if (!board_id || !title)
      return res.status(400).json({ success: false, message: 'Board and title required' });

    const [result] = await db.query(
      'INSERT INTO tasks (board_id, title, description, assigned_to, priority, due_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [board_id, title, description || '', assigned_to || null, priority || 'medium', due_date || null, req.user.id]
    );

    res.json({ success: true, taskId: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT t.*, u.username AS assigned_username, c.username AS creator_username
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assigned_to
      LEFT JOIN users c ON c.id = t.created_by
      WHERE t.id = ?
    `, [req.params.id]);

    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Task not found' });

    const [comments] = await db.query(`
      SELECT cm.*, u.username
      FROM comments cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.task_id = ?
      ORDER BY cm.created_at ASC
    `, [req.params.id]);

    res.json({ success: true, task: rows[0], comments });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.put('/:id', auth, async (req, res) => {
  try {
    const { title, description, assigned_to, priority, due_date, board_id } = req.body;
    await db.query(
      'UPDATE tasks SET title=?, description=?, assigned_to=?, priority=?, due_date=?, board_id=? WHERE id=?',
      [title, description, assigned_to || null, priority, due_date || null, board_id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    await db.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.put('/:id/move', auth, async (req, res) => {
  try {
    const { board_id } = req.body;
    await db.query('UPDATE tasks SET board_id = ? WHERE id = ?', [board_id, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;