/**
 * Process Manager for Desktop App
 * 
 * Handles starting/stopping:
 * - Docker Desktop
 * - Supabase (docker compose)
 * - Node.js Backend
 */

const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');

const { app } = require('electron');

// Port Configuration
const BACKEND_PORT = 3002;
const SUPABASE_PORT = 8000;

// Track whether services have been started
let servicesStarted = false;

// Configuration
const isPackaged = app.isPackaged;
const userDataPath = app.getPath('userData');
const SERVICES_HOME = path.join(userDataPath, 'app-services');

console.log('--- Process Manager Initializing ---');
if (isPackaged) {
    console.log('Running in PACKAGED mode');
    console.log('Resources Path:', process.resourcesPath);
    console.log('Services Home (Writable):', SERVICES_HOME);
} else {
    console.log('Running in DEVELOPMENT mode');
    console.log('Dirname:', __dirname);
}

const BACKEND_DIR = isPackaged 
    ? path.join(SERVICES_HOME, 'backend')
    : path.join(__dirname, '..', 'Backend');

const SUPABASE_DIR = isPackaged 
    ? path.join(SERVICES_HOME, 'supabase-docker')
    : path.join(__dirname, '..', 'Supabase-docker');

/**
 * Deep copy of a directory
 */
function copyRecursiveSync(src, dest) {
    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }
        fs.readdirSync(src).forEach((childItemName) => {
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
        });
    } else {
        // Only copy file if it doesn't exist or is newer
        if (!fs.existsSync(dest) || fs.statSync(src).mtime > fs.statSync(dest).mtime) {
            try {
                fs.copyFileSync(src, dest);
            } catch (err) {
                console.warn(`Could not copy ${src} to ${dest}: ${err.message}`);
            }
        }
    }
}

/**
 * Ensure services are available in a writable directory in production
 */
async function ensureServicesMigrated() {
    if (!isPackaged) return;

    if (!fs.existsSync(SERVICES_HOME)) {
        fs.mkdirSync(SERVICES_HOME, { recursive: true });
    }

    const resourcesBackend = path.join(process.resourcesPath, 'backend');
    const resourcesSupabase = path.join(process.resourcesPath, 'supabase-docker');

    console.log('📂 Migrating services to writable directory...');
    
    if (fs.existsSync(resourcesBackend)) {
        console.log('   Syncing Backend...');
        copyRecursiveSync(resourcesBackend, BACKEND_DIR);
    }

    if (fs.existsSync(resourcesSupabase)) {
        console.log('   Syncing Supabase...');
        copyRecursiveSync(resourcesSupabase, SUPABASE_DIR);
    }
    
    console.log('✅ Service migration complete');
}

// Process references
let backendProcess = null;

/**
 * Execute a shell command and return promise
 */
function execCommand(command, options = {}) {
    return new Promise((resolve, reject) => {
        console.log(`⚙️  Executing: ${command}`);
        exec(command, { ...options, maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
            if (error) {
                console.error(`❌ Command failed: ${command}`);
                console.error(`   Error: ${error.message}`);
                reject(error);
                return;
            }
            if (stdout) console.log(`   ${stdout.trim()}`);
            resolve({ stdout, stderr });
        });
    });
}

/**
 * Kill any process listening on a specific port
 */
function killPort(port) {
    return new Promise((resolve) => {
        console.log(`🧹 Cleaning up port ${port}...`);
        const cmd = `for /f "tokens=5" %a in ('netstat -aon ^| findstr :${port} ^| findstr LISTENING') do taskkill /F /PID %a`;
        exec(cmd, (error) => {
            // We ignore errors here because the port might already be free
            resolve();
        });
    });
}

/**
 * Wait for a TCP port to be ready
 */
function waitForPort(port, timeoutMs = 60000) {
    return new Promise((resolve, reject) => {
        const startTime = Date.now();
        const interval = 1000; // Check every 1 second

        const checkPort = () => {
            const net = require('net');
            const socket = new net.Socket();

            socket.setTimeout(1000);

            socket.on('connect', () => {
                socket.destroy();
                console.log(`✅ Port ${port} is ready`);
                resolve();
            });

            socket.on('error', (err) => {
                socket.destroy();
                if (Date.now() - startTime > timeoutMs) {
                    console.error(`❌ Timeout waiting for port ${port}`);
                    reject(new Error(`Timeout waiting for port ${port}`));
                    return;
                }
                setTimeout(checkPort, interval);
            });

            socket.on('timeout', () => {
                socket.destroy();
                if (Date.now() - startTime > timeoutMs) {
                    console.error(`❌ Timeout waiting for port ${port}`);
                    reject(new Error(`Timeout waiting for port ${port}`));
                    return;
                }
                setTimeout(checkPort, interval);
            });

            socket.connect(port, 'localhost');
        };

        checkPort();
    });
}

/**
 * Check if Docker Desktop is running
 */
async function isDockerRunning() {
    try {
        await execCommand('docker info', { timeout: 5000 });
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Start Docker Desktop (Windows)
 */
async function startDocker() {
    console.log('🐳 Checking Docker Desktop...');
    
    if (await isDockerRunning()) {
        console.log('✅ Docker Desktop is already running');
        return true;
    }

    console.log('🚀 Starting Docker Desktop...');
    
    // Try to start Docker Desktop (Windows default installation path)
    const dockerPaths = [
        'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe',
        'C:\\Program Files (x86)\\Docker\\Docker\\Docker Desktop.exe',
        path.join(process.env.LOCALAPPDATA, 'Docker', 'Docker Desktop.exe'),
        path.join(process.env.PROGRAMFILES, 'Docker', 'Docker', 'Docker Desktop.exe'),
        'C:\\Docker\\Docker\\Docker Desktop.exe'
    ];

    let started = false;
    for (const dockerPath of dockerPaths) {
        if (fs.existsSync(dockerPath)) {
            console.log(`   Found Docker at: ${dockerPath}`);
            spawn(dockerPath, [], { detached: true, stdio: 'ignore' });
            started = true;
            break;
        }
    }

    if (!started) {
        throw new Error('Docker Desktop not found. Please install Docker Desktop first.');
    }

    // Wait for Docker to be ready (can take 30-60 seconds)
    console.log('⏳ Waiting for Docker Desktop to start (this may take a minute)...');
    const maxWait = 120000; // 2 minutes
    const startTime = Date.now();

    while (Date.now() - startTime < maxWait) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        if (await isDockerRunning()) {
            console.log('✅ Docker Desktop is ready');
            return true;
        }
        process.stdout.write('.');
    }

    throw new Error('Docker Desktop failed to start within 2 minutes');
}

/**
 * Start Supabase via docker compose
 */
async function startSupabase() {
    console.log('\n📦 Starting Supabase...');

    // Check if .env exists, if not create it from .env.example
    const envPath = path.join(SUPABASE_DIR, '.env');

    if (!fs.existsSync(envPath)) {
        console.log('⚠️  .env not found in Supabase-docker, creating...');
        createSupabaseEnv(envPath);
    }

    // Run docker compose up -d and WAIT for it to complete
    console.log('⏳ Running docker compose up -d (this takes 1-2 minutes)...');
    try {
        await execCommand('docker compose up -d', {
            cwd: SUPABASE_DIR,
            timeout: 300000 // 5 minutes for first-time image pulls
        });
        console.log('✅ Docker compose started all containers');
    } catch (error) {
        console.error('❌ Docker compose failed:', error.message);
        // Try to get logs for debugging
        try {
            const { stdout } = await execCommand('docker compose ps -a', { cwd: SUPABASE_DIR, timeout: 10000 });
            console.log('Container status:', stdout);
        } catch (e) { /* ignore */ }
        throw new Error('Docker compose failed to start Supabase containers: ' + error.message);
    }

    // Now wait for Kong API gateway (port 8000) to become healthy
    // The dependency chain is: DB -> analytics -> studio -> kong
    // This can take 60-120 seconds after containers are created
    console.log('⏳ Waiting for Supabase API gateway (port 8000) to become healthy...');
    try {
        await waitForPort(SUPABASE_PORT, 180000); // 3 minutes timeout
        console.log('✅ Supabase API is ready on port 8000');
        return true;
    } catch (error) {
        // Log which containers are failing
        try {
            const { stdout } = await execCommand('docker compose ps -a', { cwd: SUPABASE_DIR, timeout: 10000 });
            console.error('Container status at timeout:\n', stdout);
        } catch (e) { /* ignore */ }
        throw new Error('Supabase API (port 8000) failed to start within timeout. Check Docker Desktop for container health.');
    }
}

/**
 * Create a desktop-optimized .env for Supabase
 */
function createSupabaseEnv(envPath) {
    const envContent = `# Supabase Desktop Configuration
# Auto-generated for Meadow De Jalsa Desktop App

# Postgres
POSTGRES_PASSWORD=postgres
POSTGRES_HOST=db
POSTGRES_DB=postgres
POSTGRES_PORT=5433

# JWT
JWT_SECRET=desktop-super-secret-jwt-key-change-in-production-2024
ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZXNrdG9wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTgzMTUzNjAwMH0.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc2MjcxOTkxLCJleHAiOjIwOTE2MzE5OTF9.hpgYruP8m2H3HeGyK2p423-v_-MPmcTaHMl6CwlUEzE
SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZXNrdG9wIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxODMxNTM2MDAwfQ.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3NzYyNzE5OTEsImV4cCI6MjA5MTYzMTk5MX0.iHmSeD7wk6VefeZ7UqQC5CxIfHYIRH2oPShorXta578

# Supabase API Keys (new format)
SUPABASE_PUBLISHABLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZXNrdG9wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTgzMTUzNjAwMH0.desktop-pub-key
SUPABASE_SECRET_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZXNrdG9wIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxODMxNTM2MDAwfQ.desktop-secret-key
JWT_KEYS=[]
JWT_JWKS=[]

# Dashboard
DASHBOARD_USERNAME=supabase
DASHBOARD_PASSWORD=desktop-password

# Secrets
SECRET_KEY_BASE=UpNVntn3cDxHJpq99YMc1T1AQgQpc8kfYTuRgBiYa15BLrx8etQoXz3gZv1/u2oq
VAULT_ENC_KEY=your-32-character-encryption-key
PG_META_CRYPTO_KEY=your-encryption-key-32-chars-min

# Analytics
LOGFLARE_PUBLIC_ACCESS_TOKEN=desktop-logflare-public
LOGFLARE_PRIVATE_ACCESS_TOKEN=desktop-logflare-private

# URLs
SUPABASE_PUBLIC_URL=http://localhost:8000
API_EXTERNAL_URL=http://localhost:8000

# Pooler
POOLER_PROXY_PORT_TRANSACTION=6543
POOLER_DEFAULT_POOL_SIZE=20
POOLER_MAX_CLIENT_CONN=100
POOLER_TENANT_ID=desktop-tenant-id
POOLER_DB_POOL_SIZE=5

# Studio
STUDIO_DEFAULT_ORGANIZATION=Meadow De Jalsa
STUDIO_DEFAULT_PROJECT=Desktop
OPENAI_API_KEY=

# Auth
SITE_URL=http://localhost:3000
ADDITIONAL_REDIRECT_URLS=
JWT_EXPIRY=3600
DISABLE_SIGNUP=false
MAILER_URLPATHS_CONFIRMATION="/auth/v1/verify"
MAILER_URLPATHS_INVITE="/auth/v1/verify"
MAILER_URLPATHS_RECOVERY="/auth/v1/verify"
MAILER_URLPATHS_EMAIL_CHANGE="/auth/v1/verify"
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
SMTP_ADMIN_EMAIL=admin@example.com
SMTP_HOST=supabase-mail
SMTP_PORT=2500
SMTP_USER=fake_mail_user
SMTP_PASS=fake_mail_password
SMTP_SENDER_NAME=fake_sender
ENABLE_ANONYMOUS_USERS=false
ENABLE_PHONE_SIGNUP=true
ENABLE_PHONE_AUTOCONFIRM=true
FUNCTIONS_VERIFY_JWT=false

# PostgREST
PGRST_DB_SCHEMAS=public,storage,graphql_public
PGRST_DB_MAX_ROWS=1000
PGRST_DB_EXTRA_SEARCH_PATH=public

# Storage
GLOBAL_S3_BUCKET=stub
REGION=stub
STORAGE_TENANT_ID=stub
S3_PROTOCOL_ACCESS_KEY_ID=625729a08b95bf1b7ff351a663f3a23c
S3_PROTOCOL_ACCESS_KEY_SECRET=850181e4652dd023b7a98c58ae0d2d34bd487ee0cc3254aed6eda37307425907

# Docker
DOCKER_SOCKET_LOCATION=/var/run/docker.sock

# Kong
KONG_HTTP_PORT=8000
KONG_HTTPS_PORT=8443
ANON_KEY_ASYMMETRIC=
SERVICE_ROLE_KEY_ASYMMETRIC=

# imgproxy
IMGPROXY_AUTO_WEBP=true
`;

    try {
        fs.writeFileSync(envPath, envContent);
        console.log('✅ Created Supabase .env file');
    } catch (error) {
        console.warn('⚠️  Could not write Supabase .env (likely permission issue):', error.message);
        if (fs.existsSync(envPath)) {
            console.log('   Using existing .env file.');
        } else {
            console.error('   CRITICAL: .env missing and cannot be created.');
        }
    }
}

/**
 * Start Node.js Backend
 */
async function startBackend() {
    console.log('\n🚀 Starting Backend...');

    // Check if dist exists (compiled version)
    const distPath = path.join(BACKEND_DIR, 'dist');
    const startCmd = fs.existsSync(distPath) ? 'npm start' : 'npm run build && npm start';

    // Copy .env.desktop to .env if .env doesn't exist
    const envPath = path.join(BACKEND_DIR, '.env');
    const envDesktopPath = path.join(BACKEND_DIR, '.env.desktop');
    
    if (!fs.existsSync(envPath) && fs.existsSync(envDesktopPath)) {
        console.log('📋 Copying .env.desktop to .env...');
        try {
            fs.copyFileSync(envDesktopPath, envPath);
        } catch (error) {
            console.warn('⚠️  Could not copy .env.desktop (likely permission issue):', error.message);
        }
    }

    // Update Supabase credentials in .env to point to local instance
    updateBackendEnv(envPath);

    // Start backend
    console.log('⏳ Starting backend server...');
    
    backendProcess = spawn('cmd', ['/c', 'npm', 'start'], {
        cwd: BACKEND_DIR,
        stdio: 'pipe',
        shell: true,
        env: {
            ...process.env,
            NODE_ENV: 'desktop',
            DESKTOP_MODE: 'true',
            PORT: BACKEND_PORT.toString()
        }
    });

    backendProcess.stdout.on('data', (data) => {
        const output = data.toString();
        console.log(`   [Backend] ${output.trim()}`);
    });

    backendProcess.stderr.on('data', (data) => {
        console.log(`   [Backend] ${data.toString().trim()}`);
    });

    // Wait for backend to be ready
    console.log(`⏳ Waiting for backend API (port ${BACKEND_PORT})...`);
    try {
        await waitForPort(BACKEND_PORT, 30000); // 30 seconds timeout
        console.log('✅ Backend is ready');
        return true;
    } catch (error) {
        throw new Error('Backend failed to start within timeout period');
    }
}

/**
 * Update backend .env to point to local Supabase
 */
function updateBackendEnv(envPath) {
    if (!fs.existsSync(envPath)) return;

    let envContent = fs.readFileSync(envPath, 'utf8');

    // Update Supabase URL to point to local instance
    envContent = envContent.replace(
        /SUPABASE_URL=.*/g,
        'SUPABASE_URL=http://localhost:8000'
    );
    envContent = envContent.replace(
        /LOCAL_SUPABASE_URL=.*/g,
        'LOCAL_SUPABASE_URL=http://localhost:8000'
    );

    // Update PostgreSQL port if needed (5432 container -> 5433 host)
    envContent = envContent.replace(
        /DATABASE_URL=.*/g,
        'DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres'
    );

    envContent = envContent.replace(
        /SUPABASE_SERVICE_ROLE_KEY=.*/g,
        'SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3NzYyNzE5OTEsImV4cCI6MjA5MTYzMTk5MX0.iHmSeD7wk6VefeZ7UqQC5CxIfHYIRH2oPShorXta578'
    );
    envContent = envContent.replace(
        /SUPABASE_ANON_KEY=.*/g,
        'SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc2MjcxOTkxLCJleHAiOjIwOTE2MzE5OTF9.hpgYruP8m2H3HeGyK2p423-v_-MPmcTaHMl6CwlUEzE'
    );

    try {
        fs.writeFileSync(envPath, envContent);
        console.log('✅ Updated backend .env for local Supabase');
    } catch (error) {
        console.warn('⚠️  Could not update backend .env (likely permission issue):', error.message);
    }
}

/**
 * Stop all services
 */
async function stopAll() {
    console.log('\n🛑 Stopping all services...');

    // Stop backend
    if (backendProcess) {
        console.log('🛑 Stopping Backend...');
        try {
            backendProcess.kill();
        } catch (e) {
            console.warn('⚠️  Error killing backend process:', e.message);
        }
        backendProcess = null;
    }

    // Always try to stop Supabase docker compose
    console.log('🛑 Stopping Supabase...');
    try {
        await execCommand('docker compose down', {
            cwd: SUPABASE_DIR,
            timeout: 60000
        });
    } catch (error) {
        console.warn('⚠️  Error stopping Supabase:', error.message);
    }

    console.log('✅ All services stopped');
}

/**
 * Check health of services by pinging their ports
 */
async function checkHealth() {
    const checkPort = (port) => {
        return new Promise((resolve) => {
            const socket = new net.Socket();
            socket.setTimeout(2000); // 2 second timeout
            
            socket.on('connect', () => {
                socket.destroy();
                resolve(true);
            });
            
            socket.on('timeout', () => {
                socket.destroy();
                resolve(false);
            });
            
            socket.on('error', () => {
                socket.destroy();
                resolve(false);
            });
            
            socket.connect(port, '127.0.0.1');
        });
    };

    const backendHealthy = await checkPort(BACKEND_PORT);
    const supabaseHealthy = await checkPort(SUPABASE_PORT);

    return {
        backend: backendHealthy,
        supabase: supabaseHealthy,
        timestamp: new Date().toISOString()
    };
}

/**
 * Stop then restart all services
 */
async function restartAll() {
    console.log('🔄 Manual restart triggered...');
    await stopAll();
    servicesStarted = false; // Reset flag to allow startAll to run again
    return await startAll();
}

/**
 * Start all backend services (Docker, Supabase, Backend)
 */
async function startAll() {
    if (servicesStarted) {
        console.log('⚠️ Services already started, skipping startAll');
        return;
    }

    console.log('🎬 Starting all services...');
    try {
        await ensureServicesMigrated();

        console.log('0️⃣ Cleaning up ports...');
        await killPort(BACKEND_PORT);
        await killPort(SUPABASE_PORT);

        // 1. Docker Desktop must be running first
        console.log('1️⃣ Ensuring Docker Desktop is running...');
        await startDocker();

        // 2. Supabase (needs Docker running, Backend needs Supabase DB)
        console.log('2️⃣ Starting Supabase (Docker)...');
        await startSupabase();
        console.log('✅ Supabase is ready!');

        // 3. Backend (needs Supabase DB to be available)
        console.log('3️⃣ Starting Node.js Backend...');
        await startBackend();
        console.log('✅ Backend is ready!');

        servicesStarted = true;
        console.log('🚀 All services are running!');
    } catch (error) {
        console.error('❌ Service startup failed:', error);
        throw error;
    }
}

module.exports = {
    startAll,
    stopAll,
    restartAll,
    checkHealth,
    waitForPort,
    isDockerRunning,
    getBackendProcess: () => backendProcess
};
