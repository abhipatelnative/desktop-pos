/**
 * Supabase Credentials Configuration
 * 
 * This file contains all Supabase connection credentials.
 * Change values here to update credentials across the entire backend application.
 * 
 * IMPORTANT: Never commit actual credentials to version control.
 * Consider using environment variables for production deployments.
 */

// Supabase Credentials
// Local Development Defaults
const LOCAL_URL = "http://localhost:8000";
const LOCAL_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3NzYyNzE5OTEsImV4cCI6MjA5MTYzMTk5MX0.iHmSeD7wk6VefeZ7UqQC5CxIfHYIRH2oPShorXta578";
const LOCAL_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc2MjcxOTkxLCJleHAiOjIwOTE2MzE5OTF9.hpgYruP8m2H3HeGyK2p423-v_-MPmcTaHMl6CwlUEzE";

// Remote Defaults
const REMOTE_URL = "https://whotybnlcucquzalbwtn.supabase.co";
const REMOTE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODcwNTgxMSwiZXhwIjoyMDc0MjgxODExfQ.hfNqTiK2b4--NQIhrFihoaWzjE5dYQ_DUtqxamF4zR4";
const REMOTE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg3MDU4MTEsImV4cCI6MjA3NDI4MTgxMX0.7NEmelmonwzjet5viRx7jFs2Z2dsEQjl7f-qHLBpBmA";

// Add diagnostic logging to debug DNS resolution issues
console.log('--- BACKEND CONFIG DIAGNOSTIC ---');
console.log('ENV SUPABASE_URL:', process.env.SUPABASE_URL || 'Not Set');
console.log('DEFAULT LOCAL_URL:', LOCAL_URL);

let finalUrl = process.env.SUPABASE_URL || LOCAL_URL;

// Safety check: if the URL is just 'rest' (common Docker internal name), 
// it will cause DNS failures outside of Docker. Force it to localhost.
if (finalUrl === 'rest' || finalUrl.includes('://rest')) {
    console.warn('⚠️ WARNING: Detected internal Docker hostname "rest". Forcing http://localhost:8000 for host-access.');
    finalUrl = 'http://localhost:8000';
}

export const SUPABASE_URL = finalUrl;
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || LOCAL_SERVICE_ROLE_KEY;
export const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || LOCAL_ANON_KEY;
export const SUPABASE_JWT_SECRET = process.env.SUPABASE_JWT_SECRET || "desktop-super-secret-jwt-key-change-in-production-2024";

console.log('EFFECTIVE SUPABASE_URL:', SUPABASE_URL);
console.log('---------------------------------');

// // Production URL (Live)
// export const SUPABASE_URL = "https://api.meadowdejalsa.in/";
// export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJhbm9uIiwKICAgICJpc3MiOiAic3VwYWJhc2UtZGVtbyIsCiAgICAiaWF0IjogMTY0MTc2OTIwMCwKICAgICJleHAiOiAxNzk5NTM1NjAwCn0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE";
// export const SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJzZXJ2aWNlX3JvbGUiLAogICAgImlzcyI6ICJzdXBhYmFzZS1kZW1vIiwKICAgICJpYXQiOiAxNjQxNzY5MjAwLAogICAgImV4cCI6IDE3OTk1MzU2MDAKfQ.DaYlNEoUrrEn2Ig7tqibS-PHK5vgusbcbo7X36XVt4Q";

// ==========================================
// Firebase Admin Credentials
// ==========================================
// You can use a local JSON file or pass individual variables.
// By default, the app will try to load `firebase-admin-key.json` from the backend directory.
// If it is not found, it will look for the env variables below.
export const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
export const FIREBASE_CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL || '';
// Ensure to encode newlines in the private key if passing via .env (or read properly)
export const FIREBASE_PRIVATE_KEY = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') || '';