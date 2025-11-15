// =============================================
// LASU INTERN MATCHING SYSTEM - BACKEND SERVER
// Using database.js module
// =============================================

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

// Import database module
const { 
    initializeDatabase, 
    insertSampleData, 
    query, 
    get, 
    run,
    closeDatabase 
} = require('./database');

const app = express();
const PORT = process.env.PORT || 8000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize database on startup
(async () => {
    try {
        await initializeDatabase();
        await insertSampleData();
        console.log('✓ Database initialized and ready');
    } catch (error) {
        console.error('Failed to initialize database:', error);
        process.exit(1);
    }
})();

// =============================================
// AUTHENTICATION MIDDLEWARE
// =============================================

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token' });
        }
        req.user = user;
        next();
    });
}

// =============================================
// API ROUTES
// =============================================

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running', timestamp: new Date() });
});

// =============================================
// AUTHENTICATION ROUTES
// =============================================

// Register
app.post('/api/auth/register', async (req, res) => {
    const { email, password, role, name, matric_number } = req.body;
    
    if (!email || !password || !role) {
        return res.status(400).json({ error: 'Email, password, and role are required' });
    }
    
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const result = await run(
            'INSERT INTO users (email, password, role) VALUES (?, ?, ?)',
            [email, hashedPassword, role]
        );
        
        const userId = result.lastID;
        
        // If student, create student record
        if (role === 'student' && name && matric_number) {
            await run(
                'INSERT INTO students (user_id, name, matric_number, email) VALUES (?, ?, ?, ?)',
                [userId, name, matric_number, email]
            );
        }
        
        res.status(201).json({ 
            message: 'User registered successfully', 
            userId: userId 
        });
    } catch (error) {
        if (error.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Email already exists' });
        }
        res.status(500).json({ error: error.message });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    
    try {
        const user = await get('SELECT * FROM users WHERE email = ?', [email]);
        
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const validPassword = await bcrypt.compare(password, user.password);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        // Update last login
        await run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
        
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({ 
            token, 
            user: { 
                id: user.id, 
                email: user.email, 
                role: user.role 
            } 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// DASHBOARD ROUTES
// =============================================

app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const stats = {};
        
        const studentCount = await get('SELECT COUNT(*) as count FROM students');
        stats.totalStudents = studentCount.count;
        
        const orgCount = await get('SELECT COUNT(*) as count FROM organizations WHERE approved = 1');
        stats.totalOrganizations = orgCount.count;
        
        const oppCount = await get('SELECT COUNT(*) as count FROM opportunities WHERE status = "open"');
        stats.totalOpportunities = oppCount.count;
        
        const matchCount = await get('SELECT COUNT(*) as count FROM matches WHERE status IN ("accepted", "active")');
        stats.totalMatched = matchCount.count;
        
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// STUDENT ROUTES
// =============================================

app.get('/api/students', async (req, res) => {
    try {
        const students = await query('SELECT * FROM students ORDER BY created_at DESC');
        
        const formattedStudents = students.map(student => ({
            ...student,
            skills: student.skills ? JSON.parse(student.skills) : [],
            interests: student.interests ? JSON.parse(student.interests) : []
        }));
        
        res.json(formattedStudents);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/students/:id', async (req, res) => {
    try {
        const student = await get('SELECT * FROM students WHERE id = ?', [req.params.id]);
        
        if (!student) {
            return res.status(404).json({ error: 'Student not found' });
        }
        
        const formattedStudent = {
            ...student,
            skills: student.skills ? JSON.parse(student.skills) : [],
            interests: student.interests ? JSON.parse(student.interests) : []
        };
        
        res.json(formattedStudent);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/students', async (req, res) => {
    const { name, matric_number, email, phone, gpa, level, skills, interests } = req.body;
    
    if (!name || !matric_number || !email) {
        return res.status(400).json({ error: 'Name, matric number, and email are required' });
    }
    
    try {
        const skillsJson = Array.isArray(skills) ? JSON.stringify(skills) : skills;
        const interestsJson = Array.isArray(interests) ? JSON.stringify(interests) : interests;
        
        const result = await run(
            'INSERT INTO students (name, matric_number, email, phone, gpa, level, skills, interests) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [name, matric_number, email, phone, gpa, level, skillsJson, interestsJson]
        );
        
        res.status(201).json({ id: result.lastID, message: 'Student created successfully' });
    } catch (error) {
        if (error.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Matric number already exists' });
        }
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/students/:id', async (req, res) => {
    const { name, email, phone, gpa, level, skills, interests, status } = req.body;
    
    try {
        const skillsJson = Array.isArray(skills) ? JSON.stringify(skills) : skills;
        const interestsJson = Array.isArray(interests) ? JSON.stringify(interests) : interests;
        
        const result = await run(
            'UPDATE students SET name = ?, email = ?, phone = ?, gpa = ?, level = ?, skills = ?, interests = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [name, email, phone, gpa, level, skillsJson, interestsJson, status, req.params.id]
        );
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Student not found' });
        }
        
        res.json({ message: 'Student updated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/students/:id', async (req, res) => {
    try {
        const result = await run('DELETE FROM students WHERE id = ?', [req.params.id]);
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Student not found' });
        }
        
        res.json({ message: 'Student deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// ORGANIZATION ROUTES
// =============================================

app.get('/api/organizations', async (req, res) => {
    try {
        const approved = req.query.approved;
        let sql = 'SELECT * FROM organizations';
        
        if (approved !== undefined) {
            sql += ' WHERE approved = ' + (approved === 'true' ? 1 : 0);
        }
        
        sql += ' ORDER BY created_at DESC';
        
        const organizations = await query(sql);
        res.json(organizations);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/organizations/:id', async (req, res) => {
    try {
        const organization = await get('SELECT * FROM organizations WHERE id = ?', [req.params.id]);
        
        if (!organization) {
            return res.status(404).json({ error: 'Organization not found' });
        }
        
        res.json(organization);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/organizations', async (req, res) => {
    const { name, industry, description, address, city, state, email, phone, website, contact_person, contact_position } = req.body;
    
    if (!name || !email) {
        return res.status(400).json({ error: 'Name and email are required' });
    }
    
    try {
        const result = await run(
            'INSERT INTO organizations (name, industry, description, address, city, state, email, phone, website, contact_person, contact_position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, industry, description, address, city, state, email, phone, website, contact_person, contact_position]
        );
        
        res.status(201).json({ id: result.lastID, message: 'Organization created successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/organizations/:id', async (req, res) => {
    const { name, industry, description, address, city, state, email, phone, website, contact_person, contact_position, approved } = req.body;
    
    try {
        const result = await run(
            'UPDATE organizations SET name = ?, industry = ?, description = ?, address = ?, city = ?, state = ?, email = ?, phone = ?, website = ?, contact_person = ?, contact_position = ?, approved = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [name, industry, description, address, city, state, email, phone, website, contact_person, contact_position, approved, req.params.id]
        );
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Organization not found' });
        }
        
        res.json({ message: 'Organization updated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// OPPORTUNITY ROUTES
// =============================================

app.get('/api/opportunities', async (req, res) => {
    try {
        const sql = `
            SELECT o.*, org.name as company, org.industry 
            FROM opportunities o
            JOIN organizations org ON o.organization_id = org.id
            WHERE org.approved = 1
            ORDER BY o.created_at DESC
        `;
        
        const opportunities = await query(sql);
        
        const formattedOpportunities = opportunities.map(opp => ({
            ...opp,
            skills: opp.skills_required ? JSON.parse(opp.skills_required) : []
        }));
        
        res.json(formattedOpportunities);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/opportunities/:id', async (req, res) => {
    try {
        const sql = `
            SELECT o.*, org.name as company, org.industry, org.address
            FROM opportunities o
            JOIN organizations org ON o.organization_id = org.id
            WHERE o.id = ?
        `;
        
        const opportunity = await get(sql, [req.params.id]);
        
        if (!opportunity) {
            return res.status(404).json({ error: 'Opportunity not found' });
        }
        
        const formattedOpportunity = {
            ...opportunity,
            skills: opportunity.skills_required ? JSON.parse(opportunity.skills_required) : []
        };
        
        res.json(formattedOpportunity);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/opportunities', async (req, res) => {
    const { organization_id, position, description, requirements, responsibilities, skills_required, location, duration, duration_months, slots, allowance, application_deadline, start_date } = req.body;
    
    if (!organization_id || !position) {
        return res.status(400).json({ error: 'Organization ID and position are required' });
    }
    
    try {
        const skillsJson = Array.isArray(skills_required) ? JSON.stringify(skills_required) : skills_required;
        
        const result = await run(
            'INSERT INTO opportunities (organization_id, position, description, requirements, responsibilities, skills_required, location, duration, duration_months, slots, allowance, application_deadline, start_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [organization_id, position, description, requirements, responsibilities, skillsJson, location, duration, duration_months, slots, allowance, application_deadline, start_date]
        );
        
        res.status(201).json({ id: result.lastID, message: 'Opportunity created successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/opportunities/:id', async (req, res) => {
    const { position, description, requirements, responsibilities, skills_required, location, duration, duration_months, slots, allowance, status } = req.body;
    
    try {
        const skillsJson = Array.isArray(skills_required) ? JSON.stringify(skills_required) : skills_required;
        
        const result = await run(
            'UPDATE opportunities SET position = ?, description = ?, requirements = ?, responsibilities = ?, skills_required = ?, location = ?, duration = ?, duration_months = ?, slots = ?, allowance = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [position, description, requirements, responsibilities, skillsJson, location, duration, duration_months, slots, allowance, status, req.params.id]
        );
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Opportunity not found' });
        }
        
        res.json({ message: 'Opportunity updated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// MATCH ROUTES
// =============================================

app.get('/api/matches', async (req, res) => {
    try {
        const sql = `
            SELECT m.*, s.name as student_name, s.matric_number, 
                   o.position, org.name as company_name
            FROM matches m
            JOIN students s ON m.student_id = s.id
            JOIN opportunities o ON m.opportunity_id = o.id
            JOIN organizations org ON m.organization_id = org.id
            ORDER BY m.created_at DESC
        `;
        
        const matches = await query(sql);
        res.json(matches);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/matches', async (req, res) => {
    const { student_id, opportunity_id, organization_id, supervisor_id, match_score } = req.body;
    
    if (!student_id || !opportunity_id || !organization_id) {
        return res.status(400).json({ error: 'Student, opportunity, and organization are required' });
    }
    
    try {
        const result = await run(
            'INSERT INTO matches (student_id, opportunity_id, organization_id, supervisor_id, match_score) VALUES (?, ?, ?, ?, ?)',
            [student_id, opportunity_id, organization_id, supervisor_id, match_score]
        );
        
        // Update student status
        await run('UPDATE students SET status = "matched", updated_at = CURRENT_TIMESTAMP WHERE id = ?', [student_id]);
        
        // Update opportunity filled slots
        await run('UPDATE opportunities SET filled_slots = filled_slots + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [opportunity_id]);
        
        res.status(201).json({ id: result.lastID, message: 'Match created successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/matches/:id', async (req, res) => {
    const { status, start_date, end_date } = req.body;
    
    try {
        const result = await run(
            'UPDATE matches SET status = ?, start_date = ?, end_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [status, start_date, end_date, req.params.id]
        );
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Match not found' });
        }
        
        res.json({ message: 'Match updated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Auto-matching algorithm
app.post('/api/matches/auto-match', async (req, res) => {
    const { student_id } = req.body;
    
    if (!student_id) {
        return res.status(400).json({ error: 'Student ID is required' });
    }
    
    try {
        const student = await get('SELECT * FROM students WHERE id = ?', [student_id]);
        
        if (!student) {
            return res.status(404).json({ error: 'Student not found' });
        }
        
        const studentSkills = student.skills ? JSON.parse(student.skills) : [];
        
        const opportunities = await query(
            'SELECT * FROM opportunities WHERE status = "open" AND filled_slots < slots'
        );
        
        const matches = opportunities.map(opp => {
            const oppSkills = opp.skills_required ? JSON.parse(opp.skills_required) : [];
            
            const matchingSkills = studentSkills.filter(skill => 
                oppSkills.some(reqSkill => 
                    skill.toLowerCase().includes(reqSkill.toLowerCase()) || 
                    reqSkill.toLowerCase().includes(skill.toLowerCase())
                )
            );
            
            const matchScore = oppSkills.length > 0 
                ? (matchingSkills.length / oppSkills.length) * 100 
                : 0;
            
            return {
                opportunity_id: opp.id,
                organization_id: opp.organization_id,
                position: opp.position,
                match_score: Math.round(matchScore * 10) / 10,
                matching_skills: matchingSkills
            };
        });
        
        matches.sort((a, b) => b.match_score - a.match_score);
        
        res.json({
            student_id: student_id,
            student_name: student.name,
            recommended_matches: matches.slice(0, 5)
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// REPORT & LOGBOOK ROUTES (Abbreviated)
// =============================================

app.get('/api/reports', async (req, res) => {
    try {
        const sql = `
            SELECT r.*, s.name as student_name, s.matric_number
            FROM reports r
            JOIN students s ON r.student_id = s.id
            ORDER BY r.submission_date DESC
        `;
        
        const reports = await query(sql);
        res.json(reports);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/reports', async (req, res) => {
    const { match_id, student_id, title, content, file_path, report_type } = req.body;
    
    if (!match_id || !student_id || !title) {
        return res.status(400).json({ error: 'Match ID, student ID, and title are required' });
    }
    
    try {
        const result = await run(
            'INSERT INTO reports (match_id, student_id, title, content, file_path, report_type) VALUES (?, ?, ?, ?, ?, ?)',
            [match_id, student_id, title, content, file_path, report_type || 'final']
        );
        
        res.status(201).json({ id: result.lastID, message: 'Report submitted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/logbooks/match/:matchId', async (req, res) => {
    try {
        const logbooks = await query(
            'SELECT * FROM logbooks WHERE match_id = ? ORDER BY entry_date DESC',
            [req.params.matchId]
        );
        
        res.json(logbooks);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/logbooks', async (req, res) => {
    const { match_id, student_id, entry_date, activities, hours_worked } = req.body;
    
    if (!match_id || !student_id || !entry_date || !activities) {
        return res.status(400).json({ error: 'Match ID, student ID, date, and activities are required' });
    }
    
    try {
        const result = await run(
            'INSERT INTO logbooks (match_id, student_id, entry_date, activities, hours_worked) VALUES (?, ?, ?, ?, ?)',
            [match_id, student_id, entry_date, activities, hours_worked]
        );
        
        res.status(201).json({ id: result.lastID, message: 'Logbook entry created successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// =============================================
// ERROR HANDLING
// =============================================

app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

// =============================================
// SERVER STARTUP
// =============================================

const server = app.listen(PORT, () => {
    console.log(`
    ==========================================
    LASU Intern Matching System Server
    ==========================================
    Server running on: http://localhost:${PORT}
    Database: SQLite (intern_matching.db)
    Environment: ${process.env.NODE_ENV || 'development'}
    ==========================================
    `);
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nShutting down server...');
    server.close(async () => {
        await closeDatabase();
        process.exit(0);
    });
});

module.exports = app;