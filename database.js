// =============================================
// DATABASE CONFIGURATION & HELPER FUNCTIONS
// =============================================

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Database file path
const DB_PATH = path.join(__dirname, 'intern_matching.db');

// Create database connection
const db = new sqlite3.Database(DB_PATH, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
        process.exit(1);
    } else {
        console.log('✓ Connected to SQLite database');
    }
});

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

// =============================================
// DATABASE SCHEMA INITIALIZATION
// =============================================

function initializeDatabase() {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Users table
            db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('student', 'supervisor', 'organization', 'admin')),
                is_active BOOLEAN DEFAULT 1,
                last_login DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) console.error('Error creating users table:', err);
            });

            // Students table
            db.run(`CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                name TEXT NOT NULL,
                matric_number TEXT UNIQUE NOT NULL,
                email TEXT NOT NULL,
                phone TEXT,
                gpa REAL CHECK(gpa >= 0 AND gpa <= 4.0),
                level TEXT,
                department TEXT DEFAULT 'Computer Science',
                skills TEXT,
                interests TEXT,
                resume_path TEXT,
                profile_image TEXT,
                cgpa REAL,
                status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'matched', 'active', 'completed', 'suspended')),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating students table:', err);
            });

            // Organizations table
            db.run(`CREATE TABLE IF NOT EXISTS organizations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                name TEXT NOT NULL,
                industry TEXT,
                description TEXT,
                address TEXT,
                city TEXT,
                state TEXT,
                email TEXT NOT NULL,
                phone TEXT,
                website TEXT,
                contact_person TEXT,
                contact_position TEXT,
                logo_path TEXT,
                approved BOOLEAN DEFAULT 0,
                approval_date DATETIME,
                rating REAL DEFAULT 0.0,
                total_interns INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating organizations table:', err);
            });

            // Opportunities table
            db.run(`CREATE TABLE IF NOT EXISTS opportunities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                organization_id INTEGER NOT NULL,
                position TEXT NOT NULL,
                description TEXT,
                requirements TEXT,
                responsibilities TEXT,
                skills_required TEXT,
                location TEXT,
                duration TEXT,
                duration_months INTEGER,
                slots INTEGER DEFAULT 1,
                filled_slots INTEGER DEFAULT 0,
                allowance REAL,
                application_deadline DATE,
                start_date DATE,
                status TEXT DEFAULT 'open' CHECK(status IN ('open', 'closed', 'filled', 'cancelled')),
                views INTEGER DEFAULT 0,
                applications INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating opportunities table:', err);
            });

            // Applications table (student applications to opportunities)
            db.run(`CREATE TABLE IF NOT EXISTS applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                opportunity_id INTEGER NOT NULL,
                organization_id INTEGER NOT NULL,
                cover_letter TEXT,
                status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'reviewed', 'shortlisted', 'accepted', 'rejected', 'withdrawn')),
                applied_date DATETIME DEFAULT CURRENT_TIMESTAMP,
                reviewed_date DATETIME,
                notes TEXT,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
                FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
                UNIQUE(student_id, opportunity_id)
            )`, (err) => {
                if (err) console.error('Error creating applications table:', err);
            });

            // Matches/Placements table
            db.run(`CREATE TABLE IF NOT EXISTS matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                opportunity_id INTEGER NOT NULL,
                organization_id INTEGER NOT NULL,
                supervisor_id INTEGER,
                application_id INTEGER,
                match_score REAL,
                status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected', 'active', 'completed', 'terminated')),
                start_date DATE,
                end_date DATE,
                actual_end_date DATE,
                acceptance_date DATETIME,
                completion_percentage INTEGER DEFAULT 0,
                student_rating INTEGER CHECK(student_rating >= 1 AND student_rating <= 5),
                organization_rating INTEGER CHECK(organization_rating >= 1 AND organization_rating <= 5),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
                FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
                FOREIGN KEY (supervisor_id) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE SET NULL
            )`, (err) => {
                if (err) console.error('Error creating matches table:', err);
            });

            // Reports table
            db.run(`CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id INTEGER NOT NULL,
                student_id INTEGER NOT NULL,
                report_type TEXT DEFAULT 'final' CHECK(report_type IN ('interim', 'final', 'monthly')),
                title TEXT NOT NULL,
                content TEXT,
                file_path TEXT,
                submission_date DATETIME DEFAULT CURRENT_TIMESTAMP,
                status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'needs_revision')),
                supervisor_comments TEXT,
                grade TEXT,
                score REAL,
                reviewed_date DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating reports table:', err);
            });

            // Logbooks table
            db.run(`CREATE TABLE IF NOT EXISTS logbooks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id INTEGER NOT NULL,
                student_id INTEGER NOT NULL,
                week_number INTEGER,
                entry_date DATE NOT NULL,
                activities TEXT NOT NULL,
                skills_learned TEXT,
                challenges TEXT,
                hours_worked INTEGER,
                supervisor_name TEXT,
                supervisor_signature TEXT,
                approved BOOLEAN DEFAULT 0,
                approved_date DATETIME,
                comments TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating logbooks table:', err);
            });

            // Supervisors table (department supervisors)
            db.run(`CREATE TABLE IF NOT EXISTS supervisors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT,
                department TEXT DEFAULT 'Computer Science',
                office_location TEXT,
                specialization TEXT,
                max_students INTEGER DEFAULT 10,
                current_students INTEGER DEFAULT 0,
                is_available BOOLEAN DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating supervisors table:', err);
            });

            // Notifications table
            db.run(`CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                type TEXT CHECK(type IN ('info', 'success', 'warning', 'error')),
                link TEXT,
                is_read BOOLEAN DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating notifications table:', err);
            });

            // Messages table (internal messaging)
            db.run(`CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender_id INTEGER NOT NULL,
                receiver_id INTEGER NOT NULL,
                subject TEXT,
                message TEXT NOT NULL,
                is_read BOOLEAN DEFAULT 0,
                read_date DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
            )`, (err) => {
                if (err) console.error('Error creating messages table:', err);
            });

            // Settings table
            db.run(`CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT UNIQUE NOT NULL,
                value TEXT,
                description TEXT,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) {
                    console.error('Error creating settings table:', err);
                } else {
                    console.log('✓ All database tables created successfully');
                    resolve();
                }
            });
        });
    });
}

// =============================================
// HELPER FUNCTIONS FOR DATABASE OPERATIONS
// =============================================

// Promisified query execution
function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) {
                reject(err);
            } else {
                resolve(rows);
            }
        });
    });
}

// Get single row
function get(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) {
                reject(err);
            } else {
                resolve(row);
            }
        });
    });
}

// Execute query (INSERT, UPDATE, DELETE)
function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) {
                reject(err);
            } else {
                resolve({ 
                    lastID: this.lastID, 
                    changes: this.changes 
                });
            }
        });
    });
}

// Begin transaction
function beginTransaction() {
    return run('BEGIN TRANSACTION');
}

// Commit transaction
function commit() {
    return run('COMMIT');
}

// Rollback transaction
function rollback() {
    return run('ROLLBACK');
}

// =============================================
// SEED DATA FUNCTIONS
// =============================================

async function insertSampleData() {
    try {
        // Check if data already exists
        const studentCount = await get("SELECT COUNT(*) as count FROM students");
        
        if (studentCount.count > 0) {
            console.log('✓ Sample data already exists');
            return;
        }

        console.log('Inserting sample data...');

        await beginTransaction();

        // Sample students
        const students = [
            ['Oyesanya Ayoola Stephen', '220591266', 'ayoola@student.lasu.edu.ng', '08012345678', 3.8, '400', JSON.stringify(['React', 'Python', 'SQL', 'JavaScript']), JSON.stringify(['Web Development', 'Data Science', 'AI']), 'matched'],
            ['Adebayo Chioma Grace', '220591267', 'chioma@student.lasu.edu.ng', '08023456789', 3.6, '400', JSON.stringify(['Java', 'Spring Boot', 'MySQL', 'REST API']), JSON.stringify(['Backend Development', 'Cloud Computing']), 'pending'],
            ['Okafor Emmanuel Chukwu', '220591268', 'emmanuel@student.lasu.edu.ng', '08034567890', 3.9, '400', JSON.stringify(['JavaScript', 'Node.js', 'MongoDB', 'Express']), JSON.stringify(['Full Stack Development', 'DevOps']), 'matched'],
            ['Adeleke Fatima Oluwa', '220591269', 'fatima@student.lasu.edu.ng', '08045678901', 3.7, '400', JSON.stringify(['Python', 'Django', 'PostgreSQL', 'Docker']), JSON.stringify(['Backend Development', 'Machine Learning']), 'pending'],
            ['Balogun Michael Tunde', '220591270', 'michael@student.lasu.edu.ng', '08056789012', 3.5, '400', JSON.stringify(['PHP', 'Laravel', 'Vue.js', 'MySQL']), JSON.stringify(['Web Development', 'E-commerce']), 'pending']
        ];

        for (const student of students) {
            await run(
                'INSERT INTO students (name, matric_number, email, phone, gpa, level, skills, interests, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                student
            );
        }

        // Sample organizations
        const organizations = [
            ['TechCorp Nigeria', 'Technology', 'Leading tech company specializing in software development and IT solutions', 'Plot 123, Victoria Island', 'Lagos', 'Lagos', 'hr@techcorp.com.ng', '01234567890', 'www.techcorp.com.ng', 'John Doe', 'HR Manager', 1],
            ['DataSystems Ltd', 'IT Services', 'Data analytics and business intelligence consulting firm', '45 Allen Avenue, Ikeja', 'Lagos', 'Lagos', 'contact@datasystems.com.ng', '01234567891', 'www.datasystems.com.ng', 'Jane Smith', 'Recruitment Lead', 1],
            ['CyberSafe Solutions', 'Cybersecurity', 'Cybersecurity services and penetration testing provider', '78 Adeola Odeku, VI', 'Lagos', 'Lagos', 'info@cybersafe.com.ng', '01234567892', 'www.cybersafe.com.ng', 'Mike Johnson', 'Technical Director', 1],
            ['FinTech Hub', 'Finance Technology', 'Financial technology and payment solutions company', '12 Admiralty Way, Lekki', 'Lagos', 'Lagos', 'careers@fintechhub.com.ng', '01234567893', 'www.fintechhub.com.ng', 'Sarah Williams', 'Talent Manager', 1],
            ['CloudNine Systems', 'Cloud Computing', 'Cloud infrastructure and SaaS solutions provider', '34 Ikorodu Road, Maryland', 'Lagos', 'Lagos', 'jobs@cloudnine.com.ng', '01234567894', 'www.cloudnine.com.ng', 'David Brown', 'Head of HR', 1]
        ];

        for (const org of organizations) {
            await run(
                'INSERT INTO organizations (name, industry, description, address, city, state, email, phone, website, contact_person, contact_position, approved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                org
            );
        }

        // Sample opportunities
        const opportunities = [
            [1, 'Software Developer Intern', 'Work on web and mobile applications using modern frameworks', 'Proficiency in JavaScript, experience with React or Vue.js, understanding of RESTful APIs', 'Develop features, write tests, participate in code reviews', JSON.stringify(['JavaScript', 'React', 'Node.js', 'Git']), 'Lagos Island', '6 months', 6, 3, 1, 50000, '2025-12-31', '2026-01-15', 'open'],
            [2, 'Data Analyst Intern', 'Analyze business data and create insightful reports', 'Knowledge of Python, SQL, and Excel; basic statistics understanding', 'Data cleaning, analysis, visualization, report generation', JSON.stringify(['Python', 'SQL', 'Excel', 'Tableau']), 'Ikeja', '4 months', 4, 2, 0, 40000, '2025-12-31', '2026-02-01', 'open'],
            [3, 'Cybersecurity Intern', 'Learn network security and ethical hacking practices', 'Basic networking knowledge, Linux familiarity, security interest', 'Security audits, vulnerability assessments, documentation', JSON.stringify(['Network Security', 'Ethical Hacking', 'Linux']), 'Victoria Island', '6 months', 6, 1, 0, 55000, '2025-12-31', '2026-01-20', 'open'],
            [4, 'Backend Developer Intern', 'Build scalable backend systems and APIs', 'Java or Python proficiency, database knowledge, API development', 'API development, database optimization, system integration', JSON.stringify(['Java', 'Spring Boot', 'MySQL', 'REST API']), 'Lekki', '5 months', 5, 2, 0, 45000, '2025-12-31', '2026-02-15', 'open'],
            [5, 'DevOps Intern', 'Learn CI/CD pipelines and cloud infrastructure', 'Linux basics, scripting knowledge, cloud platform familiarity', 'Deploy applications, monitor systems, automate processes', JSON.stringify(['Docker', 'Kubernetes', 'AWS', 'Jenkins']), 'Maryland', '6 months', 6, 2, 0, 60000, '2025-12-31', '2026-01-10', 'open']
        ];

        for (const opp of opportunities) {
            await run(
                'INSERT INTO opportunities (organization_id, position, description, requirements, responsibilities, skills_required, location, duration, duration_months, slots, filled_slots, allowance, application_deadline, start_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                opp
            );
        }

        // Sample matches
        await run(
            'INSERT INTO matches (student_id, opportunity_id, organization_id, match_score, status, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [1, 1, 1, 85.5, 'active', '2026-01-15', '2026-07-15']
        );

        await run(
            'INSERT INTO matches (student_id, opportunity_id, organization_id, match_score, status, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [3, 3, 3, 78.0, 'active', '2026-01-20', '2026-07-20']
        );

        // Insert default settings
        const settings = [
            ['system_name', 'LASU Intern Matching System', 'System name'],
            ['department', 'Computer Science', 'Department name'],
            ['university', 'Lagos State University', 'University name'],
            ['min_gpa', '2.5', 'Minimum GPA requirement'],
            ['max_supervisor_students', '10', 'Maximum students per supervisor']
        ];

        for (const setting of settings) {
            await run(
                'INSERT INTO settings (key, value, description) VALUES (?, ?, ?)',
                setting
            );
        }

        await commit();
        console.log('✓ Sample data inserted successfully');

    } catch (error) {
        await rollback();
        console.error('Error inserting sample data:', error);
        throw error;
    }
}

// =============================================
// DATABASE UTILITY FUNCTIONS
// =============================================

// Get table row count
async function getTableCount(tableName) {
    try {
        const result = await get(`SELECT COUNT(*) as count FROM ${tableName}`);
        return result.count;
    } catch (error) {
        console.error(`Error counting rows in ${tableName}:`, error);
        return 0;
    }
}

// Clear all data from a table
async function clearTable(tableName) {
    try {
        await run(`DELETE FROM ${tableName}`);
        console.log(`✓ Cleared all data from ${tableName}`);
    } catch (error) {
        console.error(`Error clearing ${tableName}:`, error);
        throw error;
    }
}

// Reset database (drop all tables)
async function resetDatabase() {
    const tables = [
        'notifications', 'messages', 'logbooks', 'reports', 
        'matches', 'applications', 'opportunities', 
        'organizations', 'students', 'supervisors', 
        'users', 'settings'
    ];

    try {
        await beginTransaction();
        
        for (const table of tables) {
            await run(`DROP TABLE IF EXISTS ${table}`);
        }
        
        await commit();
        console.log('✓ Database reset successfully');
        
        // Reinitialize
        await initializeDatabase();
        await insertSampleData();
    } catch (error) {
        await rollback();
        console.error('Error resetting database:', error);
        throw error;
    }
}

// Close database connection
function closeDatabase() {
    return new Promise((resolve, reject) => {
        db.close((err) => {
            if (err) {
                console.error('Error closing database:', err);
                reject(err);
            } else {
                console.log('✓ Database connection closed');
                resolve();
            }
        });
    });
}

// =============================================
// EXPORTS
// =============================================

module.exports = {
    db,
    initializeDatabase,
    insertSampleData,
    query,
    get,
    run,
    beginTransaction,
    commit,
    rollback,
    getTableCount,
    clearTable,
    resetDatabase,
    closeDatabase
};