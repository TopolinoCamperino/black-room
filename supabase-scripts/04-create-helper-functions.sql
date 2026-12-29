-- Script 4: Funzioni Helper

-- Funzione per ottenere tutti gli amici di un utente
CREATE OR REPLACE FUNCTION get_user_friends(user_uuid UUID)
RETURNS TABLE(
    friend_id UUID,
    friend_display_name TEXT,
    friend_email TEXT,
    friend_avatar_url TEXT,
    friendship_date TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        CASE 
            WHEN f.requester_id = user_uuid THEN f.addressee_id
            ELSE f.requester_id
        END as friend_id,
        up.display_name,
        up.email,
        up.avatar_url,
        f.created_at as friendship_date
    FROM friendships f
    JOIN user_profiles up ON (
        CASE 
            WHEN f.requester_id = user_uuid THEN f.addressee_id
            ELSE f.requester_id
        END = up.user_id
    )
    WHERE (f.requester_id = user_uuid OR f.addressee_id = user_uuid)
    AND f.status = 'accepted';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Funzione per ottenere richieste in attesa
CREATE OR REPLACE FUNCTION get_pending_requests(user_uuid UUID)
RETURNS TABLE(
    requester_id UUID,
    requester_display_name TEXT,
    requester_email TEXT,
    requester_avatar_url TEXT,
    request_date TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.requester_id,
        up.display_name,
        up.email,
        up.avatar_url,
        f.created_at
    FROM friendships f
    JOIN user_profiles up ON f.requester_id = up.user_id
    WHERE f.addressee_id = user_uuid
    AND f.status = 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Funzione per verificare se due utenti sono amici
CREATE OR REPLACE FUNCTION are_friends(user1_uuid UUID, user2_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM friendships 
        WHERE ((requester_id = user1_uuid AND addressee_id = user2_uuid) OR 
               (requester_id = user2_uuid AND addressee_id = user1_uuid))
        AND status = 'accepted'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER; 