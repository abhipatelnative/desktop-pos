/**
 * Supabase Credentials Configuration
 * 
 * This file contains all Supabase connection credentials.
 * Change values here to update credentials across the entire application.
 * 
 * IMPORTANT: Never commit actual credentials to version control.
 * Consider using environment variables for production deployments.
 */

// Detect if running in Electron
const isElectron = typeof window !== 'undefined' && (window as any).electronAPI?.isElectron;

// Local Development / Desktop Mode Credentials (http://localhost:8000)
const LOCAL_URL = "http://localhost:8000";
const LOCAL_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc2MjcxOTkxLCJleHAiOjIwOTE2MzE5OTF9.hpgYruP8m2H3HeGyK2p423-v_-MPmcTaHMl6CwlUEzE";

// Remote / Web Mode Credentials
const REMOTE_URL = "https://whotybnlcucquzalbwtn.supabase.co";
const REMOTE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg3MDU4MTEsImV4cCI6MjA3NDI4MTgxMX0.7NEmelmonwzjet5viRx7jFs2Z2dsEQjl7f-qHLBpBmA";

export const SUPABASE_URL = isElectron ? LOCAL_URL : REMOTE_URL;
export const SUPABASE_ANON_KEY = isElectron ? LOCAL_ANON_KEY : REMOTE_ANON_KEY;
export const SUPABASE_SERVICE_ROLE_KEY = isElectron 
    ? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3NzYyNzE5OTEsImV4cCI6MjA5MTYzMTk5MX0.iHmSeD7wk6VefeZ7UqQC5CxIfHYIRH2oPShorXta578"
    : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODcwNTgxMSwiZXhwIjoyMDc0MjgxODExfQ.hfNqTiK2b4--NQIhrFihoaWzjE5dYQ_DUtqxamF4zR4";

// Production URL (Live)
// export const SUPABASE_URL = "https://api.meadowdejalsa.in/";
// export const SUPABASE_SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJzZXJ2aWNlX3JvbGUiLAogICAgImlzcyI6ICJzdXBhYmFzZS1kZW1vIiwKICAgICJpYXQiOiAxNjQxNzY5MjAwLAogICAgImV4cCI6IDE3OTk1MzU2MDAKfQ.DaYlNEoUrrEn2Ig7tqibS-PHK5vgusbcbo7X36XVt4Q";
// export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJhbm9uIiwKICAgICJpc3MiOiAic3VwYWJhc2UtZGVtbyIsCiAgICAiaWF0IjogMTY0MTc2OTIwMCwKICAgICJleHAiOiAxNzk5NTM1NjAwCn0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE";
