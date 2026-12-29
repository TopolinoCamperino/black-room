-- Script 5: Aggiorna funzione get_pending_requests per includere friendship_id

-- Prima elimina la funzione esistente
DROP FUNCTION IF EXISTS get_pending_requests(uuid);

-- Ricrea la funzione per ottenere richieste in attesa includendo l'ID della friendship
CREATE OR REPLACE FUNCTION get_pending_requests(user_uuid UUID)
RETURNS TABLE(
    friendship_id INTEGER,
    requester_id UUID,
    requester_display_name TEXT,
    requester_email TEXT,
    requester_avatar_url TEXT,
    request_date TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.id as friendship_id,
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