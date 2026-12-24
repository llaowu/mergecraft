const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'public', 'materials', 'world-universities');

// 要转换的SVG文件列表
const svgFiles = [
  'ustc.svg', 'tongji.svg', 'xjtu.svg', 'hit.svg', 'whu.svg',
  'ruc.svg', 'fdu.svg', 'sjtu.svg', 'zju.svg', 'pku.svg',
  'thu.svg', 'nju.svg'
];

async function convertAll() {
  for (const file of svgFiles) {
    const svgPath = path.join(dir, file);
    const pngPath = path.join(dir, file.replace('.svg', '.png'));
    
    if (!fs.existsSync(svgPath)) {
      console.log(`跳过（不存在）: ${file}`);
      continue;
    }
    
    try {
      await sharp(svgPath, { density: 300 })
        .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toFile(pngPath);
      
      const size = fs.statSync(pngPath).size;
      console.log(`转换成功: ${file} -> ${file.replace('.svg', '.png')} (${size} bytes)`);
    } catch (e) {
      console.log(`转换失败: ${file} - ${e.message}`);
    }
  }
  console.log('全部转换完成！');
}

convertAll();
