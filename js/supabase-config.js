
// Supabase project settings से ये दोनों values लें.
// Project URL और Publishable key / anon key ही इस्तेमाल करें.
// कभी भी service_role key यहाँ न डालें.

window.GUS_SUPABASE_URL = "https://ahyvxqduytaxpkmzwjuk.supabase.co";
window.GUS_SUPABASE_KEY = "sb_publishable_Zi5_u1dVwCVwlTKG-ptJfQ_ooBI5aLI";

window.gusSupabase = supabase.createClient(
  window.GUS_SUPABASE_URL,
  window.GUS_SUPABASE_KEY
);
