-- Aggiorna le funzioni per includere privacy_settings
DROP FUNCTION IF EXISTS get_user_friends(uuid);
DROP FUNCTION IF EXISTS get_pending_requests(uuid);

-- Aggiorna get_user_friends con privacy_settings
CREATE OR REPLACE FUNCTION get_user_friends(user_uuid UUID)
RETURNS TABLE(
    friend_id UUID,
    friend_display_name TEXT,
    friend_email TEXT,
    friend_avatar_data TEXT,
    friend_avatar_type TEXT,
    friend_privacy_settings JSONB,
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
        up.avatar_data,
        up.avatar_type,
        up.privacy_settings,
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

-- Aggiorna get_pending_requests con privacy_settings
CREATE OR REPLACE FUNCTION get_pending_requests(user_uuid UUID)
RETURNS TABLE(
    requester_id UUID,
    requester_display_name TEXT,
    requester_email TEXT,
    requester_avatar_data TEXT,
    requester_avatar_type TEXT,
    requester_privacy_settings JSONB,
    request_date TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.requester_id,
        up.display_name,
        up.email,
        up.avatar_data,
        up.avatar_type,
        up.privacy_settings,
        f.created_at
    FROM friendships f
    JOIN user_profiles up ON f.requester_id = up.user_id
    WHERE f.addressee_id = user_uuid
    AND f.status = 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
