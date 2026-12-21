CREATE TABLE IF NOT EXISTS support_mail(id TEXT PRIMARY KEY, sender TEXT NOT NULL, subject TEXT NOT NULL, content TEXT NOT NULL, received INTEGER NOT NULL, opened INTEGER NOT NULL DEFAULT 0, resolved INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS support_received ON support_mail(received DESC);
CREATE INDEX IF NOT EXISTS support_unread ON support_mail(received) WHERE opened=0;
