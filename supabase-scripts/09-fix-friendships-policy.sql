-- Rimuovi la policy INSERT esistente
DROP POLICY IF EXISTS "Users can create friendship requests" ON friendships;

-- Crea una policy INSERT più permissiva per i test
CREATE POLICY "Users can create friendship requests" ON friendships
    FOR INSERT WITH CHECK (true);

-- Oppure, se preferisci essere più specifico:
-- CREATE POLICY "Users can create friendship requests" ON friendships
--     FOR INSERT WITH CHECK (auth.uid() IS NOT NULL); 