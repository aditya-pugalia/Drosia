import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

const { data, error } = await supabase.auth.getSession();

if (error) {
    console.error(error);
    document.body.append("Connection error: " + error.message);
} else {
    document.body.append("Client initialized successfully!");
}