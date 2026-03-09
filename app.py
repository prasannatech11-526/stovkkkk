from flask import Flask, request, jsonify, send_from_directory
import sqlite3
import os
from datetime import datetime

app = Flask(__name__, static_folder='../frontend', static_url_path='/')

# Use /tmp for db storage on Vercel as /var/task is read-only
if os.environ.get('VERCEL') == '1':
    DB_PATH = '/tmp/stationery.db'
else:
    DB_PATH = os.path.join(os.path.dirname(__file__), 'stationery.db')

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Items
    c.execute('''CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        unit TEXT NOT NULL,
        total_quantity INTEGER DEFAULT 0
    )''')

    # Departments
    c.execute('''CREATE TABLE IF NOT EXISTS departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE
    )''')

    # Admins
    c.execute('''CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
    )''')

    # Stock In
    c.execute('''CREATE TABLE IF NOT EXISTS stock_in (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        item_id INTEGER,
        quantity INTEGER,
        FOREIGN KEY(item_id) REFERENCES items(id)
    )''')

    # Stock Out
    c.execute('''CREATE TABLE IF NOT EXISTS stock_out (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        item_id INTEGER,
        dept_id INTEGER,
        quantity INTEGER,
        purpose TEXT,
        FOREIGN KEY(item_id) REFERENCES items(id),
        FOREIGN KEY(dept_id) REFERENCES departments(id)
    )''')

    # Seed Data
    c.execute("SELECT count(*) FROM items")
    if c.fetchone()[0] == 0:
        c.executemany("INSERT INTO items (name, unit, total_quantity) VALUES (?, ?, ?)", [
            ("A4 Paper Bundle", "Bundle", 0),
            ("Pen (Blue)", "Piece", 0),
            ("Pen (Red)", "Piece", 0),
            ("Marker (Black)", "Piece", 0),
            ("Marker (Red)", "Piece", 0),
            ("Whiteboard Eraser", "Piece", 0),
            ("Stapler", "Piece", 0),
            ("Stapler Pins", "Box", 0),
            ("Files / Folders", "Piece", 0),
            ("Notebook", "Piece", 0),
            ("Chart Paper", "Piece", 0)
        ])

    c.execute("SELECT count(*) FROM departments")
    if c.fetchone()[0] == 0:
        c.executemany("INSERT INTO departments (name) VALUES (?)", [
            ("Computer Science",), ("Electrical Engineering",), ("Administration",), ("Library",),
            ("Mechanical Engineering",), ("Civil Engineering",), ("Information Technology",),
            ("Electronics and Communication",), ("Biotechnology",), ("Chemistry",), ("Physics",)
        ])

    conn.commit()
    conn.close()

init_db()

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/')
def index():
    return send_from_directory('../frontend', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('../frontend', path)

# --- AUTH ---
@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')
    
    if not username or not email or not password or len(password) < 8:
        return jsonify({'error': 'Invalid input. Password must be at least 8 characters.'}), 400
        
    try:
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('INSERT INTO admins (username, email, password) VALUES (?, ?, ?)', (username, email, password))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Registration successful'}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username or Email already exists'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    
    conn = get_db_connection()
    admin = conn.execute('SELECT * FROM admins WHERE username = ? AND password = ?', (username, password)).fetchone()
    conn.close()
    
    if admin:
        return jsonify({'message': 'Login successful', 'token': f'fake-jwt-token-{admin["id"]}', 'username': admin['username']}), 200
        
    # Fallback to default admin
    if username == 'admin' and password == 'admin123':
        return jsonify({'message': 'Login successful', 'token': 'fake-jwt-token-123', 'username': 'admin'}), 200
        
    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/api/forgot-password', methods=['POST'])
def forgot_password():
    data = request.json
    email = data.get('email')
    
    conn = get_db_connection()
    admin = conn.execute('SELECT password FROM admins WHERE email = ?', (email,)).fetchone()
    conn.close()
    
    if admin:
        # Simulate sending email for demo
        return jsonify({'message': f'Password recovery email sent! (Demo: Your password is "{admin["password"]}")'}), 200
    else:
        return jsonify({'error': 'Email not found'}), 404

# --- ITEMS ---
@app.route('/api/items', methods=['GET'])
def get_items():
    conn = get_db_connection()
    items = conn.execute('SELECT * FROM items ORDER BY name').fetchall()
    conn.close()
    return jsonify([dict(item) for item in items])

@app.route('/api/items', methods=['POST'])
def add_item():
    data = request.json
    try:
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('INSERT INTO items (name, unit, total_quantity) VALUES (?, ?, ?)',
                  (data['name'], data['unit'], data.get('total_quantity', 0)))
        conn.commit()
        item_id = c.lastrowid
        conn.close()
        return jsonify({'id': item_id, 'message': 'Item added'}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 400

# --- DEPARTMENTS ---
@app.route('/api/departments', methods=['GET'])
def get_departments():
    conn = get_db_connection()
    depts = conn.execute('SELECT * FROM departments ORDER BY name').fetchall()
    conn.close()
    return jsonify([dict(dept) for dept in depts])

# --- STOCK IN ---
@app.route('/api/stock-in/bulk', methods=['POST'])
def bulk_stock_in():
    data = request.json
    date = data.get('date')
    items = data.get('items')
    
    if not date or not items:
        return jsonify({'error': 'Missing data'}), 400

    conn = get_db_connection()
    try:
        conn.execute('BEGIN TRANSACTION')
        for item in items:
            conn.execute('INSERT INTO stock_in (date, item_id, quantity) VALUES (?, ?, ?)',
                         (date, item['item_id'], item['quantity']))
            conn.execute('UPDATE items SET total_quantity = total_quantity + ? WHERE id = ?',
                         (item['quantity'], item['item_id']))
        conn.commit()
        return jsonify({'message': 'Bulk stock added'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/stock-in', methods=['GET'])
def get_stock_in():
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    item_id = request.args.get('item_id')

    query = '''
        SELECT s.id, s.date, s.quantity, i.name as item_name, i.unit 
        FROM stock_in s 
        JOIN items i ON s.item_id = i.id 
        WHERE 1=1
    '''
    params = []

    if start_date:
        query += " AND s.date >= ?"
        params.append(start_date)
    if end_date:
        query += " AND s.date <= ?"
        params.append(end_date)
    if item_id:
        query += " AND s.item_id = ?"
        params.append(item_id)

    query += " ORDER BY s.date DESC"

    conn = get_db_connection()
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return jsonify([dict(row) for row in rows])

# --- STOCK OUT ---
@app.route('/api/stock-out', methods=['POST'])
def stock_out():
    data = request.json
    # Validation
    if not all(k in data for k in ('date', 'item_id', 'dept_id', 'quantity', 'purpose')):
        return jsonify({'error': 'Missing fields'}), 400

    conn = get_db_connection()
    try:
        # Check stock
        item = conn.execute('SELECT total_quantity FROM items WHERE id = ?', (data['item_id'],)).fetchone()
        if not item or item['total_quantity'] < data['quantity']:
            return jsonify({'error': 'Insufficient stock'}), 400

        conn.execute('BEGIN TRANSACTION')
        conn.execute('''
            INSERT INTO stock_out (date, item_id, dept_id, quantity, purpose) 
            VALUES (?, ?, ?, ?, ?)
        ''', (data['date'], data['item_id'], data['dept_id'], data['quantity'], data['purpose']))
        
        conn.execute('UPDATE items SET total_quantity = total_quantity - ? WHERE id = ?',
                     (data['quantity'], data['item_id']))
        conn.commit()
        return jsonify({'message': 'Stock issued'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/stock-out', methods=['GET'])
def get_stock_out():
    start_date = request.args.get('start_date')
    end_date = request.args.get('end_date')
    item_id = request.args.get('item_id')
    dept_id = request.args.get('dept_id')

    query = '''
        SELECT s.id, s.date, s.quantity, s.purpose, i.name as item_name, d.name as dept_name 
        FROM stock_out s 
        JOIN items i ON s.item_id = i.id 
        JOIN departments d ON s.dept_id = d.id
        WHERE 1=1
    '''
    params = []

    if start_date:
        query += " AND s.date >= ?"
        params.append(start_date)
    if end_date:
        query += " AND s.date <= ?"
        params.append(end_date)
    if item_id:
        query += " AND s.item_id = ?"
        params.append(item_id)
    if dept_id:
        query += " AND s.dept_id = ?"
        params.append(dept_id)

    query += " ORDER BY s.date DESC"

    conn = get_db_connection()
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return jsonify([dict(row) for row in rows])

# --- DASHBOARD ---
@app.route('/api/dashboard', methods=['GET'])
def get_dashboard():
    today = datetime.now().strftime('%Y-%m-%d')
    conn = get_db_connection()
    
    total_items = conn.execute('SELECT COUNT(*) FROM items').fetchone()[0]
    total_stock = conn.execute('SELECT SUM(total_quantity) FROM items').fetchone()[0] or 0
    today_in = conn.execute('SELECT SUM(quantity) FROM stock_in WHERE date = ?', (today,)).fetchone()[0] or 0
    today_out = conn.execute('SELECT SUM(quantity) FROM stock_out WHERE date = ?', (today,)).fetchone()[0] or 0

    conn.close()
    return jsonify({
        'totalItems': total_items,
        'totalStock': total_stock,
        'todayIn': today_in,
        'todayOut': today_out
    })

if __name__ == '__main__':
    app.run(port=5000)
