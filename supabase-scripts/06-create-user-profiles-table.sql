-- Crea la tabella user_profiles se non esiste
CREATE TABLE IF NOT EXISTS user_profiles (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT,
    avatar_data TEXT,
    avatar_type TEXT DEFAULT 'base64',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crea un indice per email per ricerche veloci
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON user_profiles(email);

-- Crea un indice per user_id per ricerche veloci
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_id ON user_profiles(user_id);

-- Abilita RLS (Row Level Security)
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- Crea policy per permettere agli utenti di vedere i propri profili
CREATE POLICY "Users can view their own profile" ON user_profiles
    FOR SELECT USING (auth.uid() = user_id);

-- Crea policy per permettere agli utenti di inserire i propri profili
CREATE POLICY "Users can insert their own profile" ON user_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Crea policy per permettere agli utenti di aggiornare i propri profili
CREATE POLICY "Users can update their own profile" ON user_profiles
    FOR UPDATE USING (auth.uid() = user_id);

-- Crea policy per permettere agli utenti di vedere i profili degli altri (per le amicizie)
CREATE POLICY "Users can view other profiles for friendships" ON user_profiles
    FOR SELECT USING (true);

-- Crea una funzione per aggiornare automaticamente updated_at
CREATE OR REPLACE FUNCTION update_user_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Crea un trigger per aggiornare automaticamente updated_at
CREATE TRIGGER update_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_user_profiles_updated_at(); 