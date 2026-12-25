import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

if (process.platform !== 'darwin') throw new Error('The macOS candidate requires the macOS SDK');
const output = path.resolve('packages/Gravehook.app/Contents');
const binary = path.join(output, 'MacOS/Gravehook');
await mkdir(path.dirname(binary), { recursive: true });
await mkdir(path.join(output, 'Resources/site'), { recursive: true });
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
const manifest = JSON.parse(await readFile('dist/build-manifest.json', 'utf8'));
const nativeRevision = createHash('sha256').update(await readFile('desktop/Gravehook.swift')).update(await readFile('scripts/package-mac.mjs')).digest('hex').slice(0,10);
for (const file of [...manifest.files.map(row=>row.file), 'build-manifest.json']) {
  await copyFile(path.join('dist',file),path.join(output,'Resources/site',file));
}
const info = { CFBundleIdentifier: 'game.gravehook.desktop', CFBundleName: 'Gravehook', CFBundleExecutable: 'Gravehook',
  CFBundlePackageType: 'APPL', CFBundleShortVersionString: version, CFBundleVersion: '1', LSMinimumSystemVersion: '14.0',
  NSPrincipalClass: 'NSApplication', GravehookBuild: manifest.build, GravehookHost: nativeRevision };
const metadata = Object.entries(info).map(([key,value]) => '<key>' + key + '</key><string>' + value + '</string>').join('\n');
await writeFile(path.join(output, 'Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict>' + metadata +
  '<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict></dict></plist>');
execFileSync('xcrun', ['swiftc', '-O', '-target', (process.arch === 'arm64' ? 'arm64' : 'x86_64') + '-apple-macos14.0',
  '-module-cache-path', path.resolve('packages/swift-cache'), 'desktop/Gravehook.swift', '-o', binary], { stdio: 'inherit' });
execFileSync('codesign', ['--force','--sign','-',path.dirname(output)], { stdio: 'inherit' });
console.log(path.dirname(output));
const archive = path.resolve('packages', 'Gravehook-'+manifest.build+'-mac-'+process.arch+'-'+nativeRevision+'.zip');
execFileSync('/usr/bin/ditto', ['-c','-k','--keepParent',path.dirname(output),archive]);
console.log(archive);
