const router = require('express').Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// Get all projects for logged in user
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT p.*, u.username AS owner_name,
        (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count,
        (SELECT COUNT(*) FROM boards b WHERE b.project_id = p.id) AS board_count
      FROM projects p
      JOIN users u ON u.id = p.owner_id
      WHERE p.owner_id = ? OR p.id IN (
        SELECT project_id FROM project_members WHERE user_id = ?
      )
      ORDER BY p.created_at DESC
    `, [req.user.id, req.user.id]);
    res.json({ success: true, projects: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Create project
router.post('/', auth, async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Project name required' });

    const [result] = await db.query(
      'INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
      [name, description || '', req.user.id]
    );

    // Add default boards
    await db.query(
      'INSERT INTO boards (project_id, name, position) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)',
      [result.insertId, 'To Do', 0, result.insertId, 'In Progress', 1, result.insertId, 'Done', 2]
    );

    // Add owner as member
    await db.query(
      'INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [result.insertId, req.user.id, 'owner']
    );

    res.json({ success: true, projectId: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get single project with boards and tasks
router.get('/:id', auth, async (req, res) => {
  try {
    const [projects] = await db.query(
      'SELECT p.*, u.username AS owner_name FROM projects p JOIN users u ON u.id = p.owner_id WHERE p.id = ?',
      [req.params.id]
    );
    if (!projects.length) return res.status(404).json({ success: false, message: 'Project not found' });

    const [boards] = await db.query(
      'SELECT * FROM boards WHERE project_id = ? ORDER BY position ASC',
      [req.params.id]
    );

    const [tasks] = await db.query(`
      SELECT t.*, u.username AS assigned_username
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assigned_to
      WHERE t.board_id IN (SELECT id FROM boards WHERE project_id = ?)
      ORDER BY t.position ASC
    `, [req.params.id]);

    const [members] = await db.query(`
      SELECT u.id, u.username, u.email, pm.role
      FROM project_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = ?
    `, [req.params.id]);

    res.json({ success: true, project: projects[0], boards, tasks, members });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Delete project
router.delete('/:id', auth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT owner_id FROM projects WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Project not found' });
    if (rows[0].owner_id !== req.user.id) return res.status(403).json({ success: false, message: 'Not authorized' });

    await db.query('DELETE FROM projects WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Add member to project
router.post('/:id/members', auth, async (req, res) => {
  try {
    const { username } = req.body;
    const [users] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
    if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });

    await db.query(
      'INSERT IGNORE INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [req.params.id, users[0].id, 'member']
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;