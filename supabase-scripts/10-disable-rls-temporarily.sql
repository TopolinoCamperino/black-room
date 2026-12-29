-- Disabilita temporaneamente RLS sulla tabella friendships per i test
ALTER TABLE friendships DISABLE ROW LEVEL SECURITY;

-- Dopo i test, riabilita RLS con:
-- ALTER TABLE friendships ENABLE ROW LEVEL SECURITY; 