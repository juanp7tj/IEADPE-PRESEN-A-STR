-- EBD Santa Rita - Schema inicial para Cloudflare D1
-- Compatível com a estrutura atual do Turso/libSQL

-- Tabela de usuários
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    nome TEXT,
    role TEXT NOT NULL DEFAULT 'professor' CHECK (role IN ('admin','coordenador','professor')),
    ativo INTEGER NOT NULL DEFAULT 1,
    hash TEXT NOT NULL,
    criado TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de alunos (students)
CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    tel TEXT DEFAULT '',
    nasc TEXT,
    turma TEXT NOT NULL DEFAULT '',
    resp TEXT DEFAULT '',
    obs TEXT DEFAULT '',
    criado TEXT,
    arquivado INTEGER NOT NULL DEFAULT 0
);

-- Tabela de presença (attendance)
CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    sid TEXT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('P','A','J')),
    por TEXT,
    UNIQUE(sid, date)
);

-- Tabela de configurações (settings) - armazena JSON na coluna data
CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
);

-- Tabela de logs de auditoria (audit_logs) - armazena JSON na coluna data
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS ix_att_date ON attendance(date);
CREATE INDEX IF NOT EXISTS ix_att_sid ON attendance(sid);
CREATE INDEX IF NOT EXISTS ix_students_turma ON students(turma);
CREATE INDEX IF NOT EXISTS ix_students_arquivado ON students(arquivado);
CREATE INDEX IF NOT EXISTS ix_audit_logs_id ON audit_logs(id DESC);