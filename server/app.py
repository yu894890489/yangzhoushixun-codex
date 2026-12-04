import hmac
import json
import os
import random
import secrets
import sqlite3
from pathlib import Path
from uuid import UUID

from flask import Flask, abort, g, jsonify, request, send_file, send_from_directory, session

from .workbook import read_excel, template_file

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
SCHEMA = '''
CREATE TABLE IF NOT EXISTS banks (
    id INTEGER PRIMARY KEY, tag TEXT NOT NULL, filename TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY, bank_id INTEGER NOT NULL REFERENCES banks(id),
    kind TEXT NOT NULL, prompt TEXT NOT NULL, options TEXT NOT NULL,
    answer TEXT NOT NULL, points INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS question_bank ON questions(bank_id);
CREATE TABLE IF NOT EXISTS papers (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, sources TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE TABLE IF NOT EXISTS paper_questions (
    paper_id INTEGER NOT NULL REFERENCES papers(id), position INTEGER NOT NULL,
    question_id INTEGER NOT NULL REFERENCES questions(id),
    PRIMARY KEY(paper_id, position), UNIQUE(paper_id, question_id)
);
CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY, paper_id INTEGER NOT NULL REFERENCES papers(id),
    candidate TEXT NOT NULL, answers TEXT NOT NULL, score INTEGER NOT NULL,
    total INTEGER NOT NULL, correct INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
'''


def database():
    if 'db' not in g:
        g.db = sqlite3.connect(g.db_path, timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute('PRAGMA foreign_keys = ON')
    return g.db


def required_text(value, label, limit=100):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        abort(400, f'{label}应为 1–{limit} 个字符')
    return value.strip()


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400, '请求格式无效')
    return data


def paper_questions(paper_id):
    questions = database().execute('''
        SELECT q.* FROM paper_questions pq JOIN questions q ON q.id = pq.question_id
        WHERE pq.paper_id = ? ORDER BY pq.position
    ''', (paper_id,)).fetchall()
    if not questions:
        abort(404, '试卷不存在')
    return questions


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        DATABASE=os.getenv('CDU_DATABASE') or ROOT / 'data' / 'training.sqlite3',
        SECRET_KEY=os.getenv('CDU_SECRET_KEY') or secrets.token_hex(32),
        TEACHER_PASSWORD=os.getenv('CDU_TEACHER_PASSWORD') or 'cdu-training-local',
        MAX_CONTENT_LENGTH=10 * 1024 * 1024,
        SESSION_COOKIE_SAMESITE='Strict',
        SESSION_COOKIE_SECURE=os.getenv('CDU_COOKIE_SECURE') == '1',
    )
    app.config.update(config or {})
    path = Path(app.config['DATABASE'])
    path.parent.mkdir(parents=True, exist_ok=True)
    with app.app_context():
        g.db_path = path
        db = database()
        try:
            db.execute('PRAGMA journal_mode = WAL')
            db.executescript(SCHEMA)
        finally:
            g.pop('db').close()

    @app.before_request
    def prepare_request():
        g.db_path = path
        if request.path.startswith(('/api/teacher/', '/api/banks')) and request.endpoint != 'teacher_session':
            if not session.get('teacher'):
                abort(401, '请先登录教师工作台')

    @app.teardown_appcontext
    def close_database(_error):
        db = g.pop('db', None)
        if db is not None:
            db.close()

    @app.errorhandler(400)
    @app.errorhandler(401)
    @app.errorhandler(404)
    @app.errorhandler(409)
    @app.errorhandler(413)
    def handle_error(error):
        return jsonify(error='文件或请求大小超过 10 MB' if error.code == 413 else error.description), error.code

    @app.route('/api/teacher/session', methods=['GET', 'POST', 'DELETE'])
    def teacher_session():
        if request.method == 'POST':
            password = required_text(body().get('password'), '教师口令', 256)
            if not hmac.compare_digest(password.encode(), app.config['TEACHER_PASSWORD'].encode()):
                abort(401, '教师口令不正确')
            session.clear()
            session['teacher'] = True
        elif request.method == 'DELETE':
            session.clear()
        return jsonify(teacher=bool(session.get('teacher')))

    @app.get('/api/template')
    def download_template():
        return send_file(template_file(), as_attachment=True, download_name='实训题库导入模板.xlsx',
                         mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')

    @app.route('/api/banks', methods=['GET', 'POST'])
    def banks():
        db = database()
        if request.method == 'GET':
            rows = db.execute('''
                SELECT b.*, count(q.id) AS question_count FROM banks b
                LEFT JOIN questions q ON q.bank_id = b.id GROUP BY b.id ORDER BY b.id DESC
            ''')
            return jsonify([dict(row) for row in rows])
        tag = required_text(request.form.get('tag'), '题库标签', 60)
        file = request.files.get('file')
        if file is None or not file.filename:
            abort(400, '请选择 Excel 题库')
        try:
            questions = read_excel(file)
        except ValueError as error:
            abort(400, str(error))
        filename = file.filename.replace('\\', '/').rsplit('/', 1)[-1][:255]
        with db:
            bank_id = db.execute('INSERT INTO banks(tag, filename) VALUES (?, ?)', (tag, filename)).lastrowid
            db.executemany('''
                INSERT INTO questions(bank_id, kind, prompt, options, answer, points) VALUES (?, ?, ?, ?, ?, ?)
            ''', [(bank_id, kind, prompt, json.dumps(options, ensure_ascii=False), json.dumps(answer), points)
                  for kind, prompt, options, answer, points in questions])
        return jsonify(id=bank_id, tag=tag, question_count=len(questions)), 201

    @app.get('/api/papers')
    def papers():
        rows = database().execute('''
            SELECT p.id, p.name, p.created_at, p.sources, count(q.id) AS question_count, sum(q.points) AS total
            FROM papers p JOIN paper_questions pq ON p.id = pq.paper_id
            JOIN questions q ON pq.question_id = q.id GROUP BY p.id ORDER BY p.id DESC
        ''')
        return jsonify([{**dict(row), 'sources': json.loads(row['sources'])} for row in rows])

    @app.post('/api/teacher/papers')
    def create_paper():
        data = body()
        name = required_text(data.get('name'), '试卷名称')
        selections = data.get('selections')
        if not isinstance(selections, list) or not 1 <= len(selections) <= 100:
            abort(400, '请选择 1–100 个题库')
        db = database()
        used_banks = set()
        selected = []
        sources = []
        for selection in selections:
            if not isinstance(selection, dict):
                abort(400, '题库抽题格式无效')
            bank_id = selection.get('bank_id')
            count = selection.get('count')
            if type(bank_id) is not int or not 1 <= bank_id <= 2**63 - 1 or bank_id in used_banks:
                abort(400, '题库无效或重复选择')
            if type(count) is not int or not 1 <= count <= 10000:
                abort(400, '每个题库的抽题数量必须为正整数')
            if len(selected) + count > 10000:
                abort(400, '每份试卷最多 10,000 题')
            bank = db.execute('SELECT tag FROM banks WHERE id = ?', (bank_id,)).fetchone()
            if bank is None:
                abort(400, '所选题库不存在')
            pool = [row['id'] for row in db.execute('SELECT id FROM questions WHERE bank_id = ?', (bank_id,))]
            if count > len(pool):
                abort(400, f'题库「{bank["tag"]}」仅有 {len(pool)} 题')
            used_banks.add(bank_id)
            selected.extend(random.sample(pool, count))
            sources.append({'bank_id': bank_id, 'tag': bank['tag'], 'count': count})
        random.shuffle(selected)
        with db:
            paper_id = db.execute('INSERT INTO papers(name, sources) VALUES (?, ?)',
                                  (name, json.dumps(sources, ensure_ascii=False))).lastrowid
            db.executemany('INSERT INTO paper_questions VALUES (?, ?, ?)',
                           ((paper_id, position, question_id) for position, question_id in enumerate(selected, 1)))
        return jsonify(id=paper_id, name=name, question_count=len(selected)), 201

    @app.get('/api/papers/<int:paper_id>')
    def get_paper(paper_id):
        questions = paper_questions(paper_id)
        paper = database().execute('SELECT id, name FROM papers WHERE id = ?', (paper_id,)).fetchone()
        return jsonify(**dict(paper), questions=[
            {**{key: row[key] for key in ('id', 'kind', 'prompt', 'points')}, 'options': json.loads(row['options'])}
            for row in questions
        ])

    @app.post('/api/papers/<int:paper_id>/attempts')
    def submit(paper_id):
        data = body()
        candidate = required_text(data.get('candidate'), '考生姓名', 60)
        answers = data.get('answers')
        if not isinstance(answers, dict):
            abort(400, '答题数据格式无效')
        try:
            attempt_id = str(UUID(str(data.get('attempt_id'))))
        except ValueError:
            abort(400, '考试提交编号无效')
        questions = paper_questions(paper_id)
        if not set(answers) <= {str(row['id']) for row in questions}:
            abort(400, '答题数据包含试卷以外的题目')
        score = correct = total = 0
        for row in questions:
            selected = answers.get(str(row['id']), [])
            if (not isinstance(selected, list)
                    or any(not isinstance(key, str) or key not in json.loads(row['options']) for key in selected)
                    or len(set(selected)) != len(selected)
                    or (row['kind'] != '多选' and len(selected) > 1)):
                abort(400, '选项格式无效')
            total += row['points']
            if sorted(selected) == json.loads(row['answer']):
                score += row['points']
                correct += 1
        serialized = json.dumps({key: sorted(value) for key, value in answers.items()}, sort_keys=True)
        db = database()
        with db:
            db.execute('INSERT OR IGNORE INTO attempts(id, paper_id, candidate, answers, score, total, correct) VALUES (?, ?, ?, ?, ?, ?, ?)',
                       (attempt_id, paper_id, candidate, serialized, score, total, correct))
            saved = db.execute('SELECT * FROM attempts WHERE id = ?', (attempt_id,)).fetchone()
            if (saved['paper_id'], saved['candidate'], saved['answers']) != (paper_id, candidate, serialized):
                abort(409, '本次考试已经提交')
        return jsonify(score=saved['score'], total=saved['total'], correct=saved['correct'], question_count=len(questions))

    @app.get('/api/teacher/attempts')
    def attempts():
        rows = database().execute('''
            SELECT a.id, a.candidate, a.score, a.total, a.created_at, p.name
            FROM attempts a JOIN papers p ON p.id = a.paper_id ORDER BY a.rowid DESC
        ''')
        return jsonify([dict(row) for row in rows])

    @app.get('/')
    def index():
        return send_from_directory(DIST, 'index.html')

    @app.get('/assets/<path:name>')
    def assets(name):
        return send_from_directory(DIST / 'assets', name)

    @app.get('/sop/<path:name>')
    def sop(name):
        return send_from_directory(DIST / 'sop', name)

    return app


if __name__ == '__main__':
    from waitress import serve

    host = os.getenv('CDU_HOST') or '127.0.0.1'
    port = int(os.getenv('CDU_PORT') or '8000')
    serve(create_app(), host=host, port=port)
