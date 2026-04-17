// afterPack hook for electron-builder
// Removes "type": "module" from the packaged package.json
// so Electron treats .js files as CommonJS (require() works).

const fs = require('fs');
const path = require('path');

exports.default = async function (context) {
    // With asar: false, files are in resources/app/
    const appDir = path.join(context.appOutDir, 'resources', 'app');
    const pkgPath = path.join(appDir, 'package.json');

    if (fs.existsSync(pkgPath)) {
        console.log('\n🔧 afterPack: Patching package.json at', pkgPath);
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

        // Remove "type": "module" so Electron treats .js as CommonJS
        delete pkg.type;

        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
        console.log('✅ afterPack: Removed "type": "module" — Electron will use CommonJS');
    } else {
        console.warn('⚠️ afterPack: package.json not found at', pkgPath);
    }
};
