const path = require('node:path');
const fs = require('node:fs/promises');
const webpack = require('webpack');
const { promisify } = require('node:util');
const { draw } = require('./illustrations.cjs');

const output = path.resolve(__dirname, '../build/showcase');

async function build() {
  // The runner owns this one output directory. Never follow a redirected build tree.
  for (const dir of [path.dirname(output), output]) {
    const stat = await fs.lstat(dir).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (stat && !stat.isDirectory()) throw Error('Expected a real directory: ' + dir);
  }
  const compiler = webpack({
    mode: 'production',
    devtool: false,
    entry: path.join(__dirname, 'index.jsx'),
    output: { path: output, filename: 'reader.[contenthash:12].js', clean: true },
    module: { rules: [
      { test: /\.jsx?$/, exclude: /node_modules/, loader: 'babel-loader',
        options: { babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'automatic' }]] } },
      { test: /\.png$/, type: 'asset/inline' },
    ] },
    resolve: { extensions: ['.js', '.jsx', '.mjs'] },
    plugins: [new webpack.DefinePlugin({
      // Use explicit browser constants. Site credentials and parent .env files never enter the demo.
      'process.env': {
        NODE_ENV: '"production"',
        REACT_APP_DATA_PATH: '"/Root/Content/Tavlat"',
        REACT_APP_PAGECONTAINER_PATH: '"/Root/Content/Tavlat/(layout)"',
        REACT_APP_API_URL: 'window.location.origin',
        REACT_APP_SITE_HOST: 'window.location.origin',
      },
    })],
    performance: { hints: false },
  });
  let stats;
  try { stats = await promisify(compiler.run.bind(compiler))(); }
  finally { await promisify(compiler.close.bind(compiler))(); }
  if (stats.hasErrors() || stats.hasWarnings()) {
    throw Error(stats.toString({ all: false, errors: true, warnings: true }));
  }
  const bundle = stats.compilation.entrypoints.get('main').getFiles().find(file => file.endsWith('.js'));
  if (!bundle) throw Error('Missing showcase bundle');
  const html = await fs.readFile(path.join(__dirname, 'index.html'), 'utf8');
  await fs.writeFile(path.join(output, 'index.html'), html.replace('READER_BUNDLE', bundle));
  await fs.copyFile(path.join(__dirname, 'reader.css'), path.join(output, 'reader.css'));
  await fs.mkdir(path.join(output, 'Root/Skins'), { recursive: true });
  for (const skin of ['paper', 'night']) {
    await fs.copyFile(path.join(__dirname, skin + '.css'), path.join(output, 'Root/Skins', skin + '.css'));
  }
  for (const name of ['river', 'ridge', 'tower', 'lake', 'forest']) {
    await fs.writeFile(path.join(output, name + '.svg'), draw(name));
  }
  console.log('Built the offline reader in build/showcase.');
}

build().catch(error => { console.error(error); process.exitCode = 1; });
