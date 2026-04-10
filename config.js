// config.js
const supabaseUrl = "https://pzvdubrmccqynwbxbdir.supabase.co";
const supabaseKey = "sb_publishable_p92rMVH1N2S9jw8H4ITByA_lWavqmSz";

const { createClient } = supabase;
const db = createClient(supabaseUrl, supabaseKey);
