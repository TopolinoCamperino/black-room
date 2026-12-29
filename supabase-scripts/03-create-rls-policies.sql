-- Script 3: RLS Policies
-- Abilita RLS
ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;

-- Policy per friendships
CREATE POLICY "Users can view their own friendships" ON friendships
    FOR SELECT USING (
        auth.uid() = requester_id OR 
        auth.uid() = addressee_id
    );

CREATE POLICY "Users can create friendship requests" ON friendships
    FOR INSERT WITH CHECK (
        auth.uid() = requester_id AND 
        requester_id != addressee_id
    );

CREATE POLICY "Users can update their own friendships" ON friendships
    FOR UPDATE USING (
        auth.uid() = addressee_id
    );

CREATE POLICY "Users can delete their own friendships" ON friendships
    FOR DELETE USING (
        auth.uid() = requester_id OR 
        auth.uid() = addressee_id
    );

-- Policy per user_blocks
CREATE POLICY "Users can view their own blocks" ON user_blocks
    FOR SELECT USING (auth.uid() = blocker_id);

CREATE POLICY "Users can create blocks" ON user_blocks
    FOR INSERT WITH CHECK (
        auth.uid() = blocker_id AND 
        blocker_id != blocked_id
    );

CREATE POLICY "Users can delete their own blocks" ON user_blocks
    FOR DELETE USING (auth.uid() = blocker_id); 