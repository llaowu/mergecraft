-- 添加"合成世界第一的大学"素材包
-- 生成时间: 2026-09-02

INSERT OR IGNORE INTO material_packs (id, name, description, author_id, levels_data, thumbnail_url, is_official, is_public, tags)
VALUES (
  'world-universities',
  '合成世界第一的大学',
  '从中科大到南大，12所名校校徽合成游戏。合成升级感受名校进阶之路，最终合成''世界第一的大学''！',
  'official',
  '[{"level":1,"name":"中科大","imageUrl":"/materials/world-universities/ustc.svg","radius":13,"score":1,"color":"#003DA5"},{"level":2,"name":"同济","imageUrl":"/materials/world-universities/tongji.svg","radius":16,"score":3,"color":"#003D7A"},{"level":3,"name":"西安交大","imageUrl":"/materials/world-universities/xjtu.svg","radius":20,"score":6,"color":"#C8102E"},{"level":4,"name":"哈工大","imageUrl":"/materials/world-universities/hit.svg","radius":25,"score":10,"color":"#003D7A"},{"level":5,"name":"武大","imageUrl":"/materials/world-universities/whu.svg","radius":31,"score":15,"color":"#C8102E"},{"level":6,"name":"人大","imageUrl":"/materials/world-universities/ruc.svg","radius":39,"score":21,"color":"#A4193D"},{"level":7,"name":"复旦","imageUrl":"/materials/world-universities/fdu.svg","radius":49,"score":28,"color":"#003D7A"},{"level":8,"name":"上海交大","imageUrl":"/materials/world-universities/sjtu.svg","radius":61,"score":36,"color":"#C8102E"},{"level":9,"name":"浙大","imageUrl":"/materials/world-universities/zju.svg","radius":75,"score":45,"color":"#003DA5"},{"level":10,"name":"北大","imageUrl":"/materials/world-universities/pku.svg","radius":91,"score":55,"color":"#8B0000"},{"level":11,"name":"清华","imageUrl":"/materials/world-universities/thu.svg","radius":109,"score":66,"color":"#4B2E83"},{"level":12,"name":"南大","imageUrl":"/materials/world-universities/nju.svg","radius":129,"score":78,"color":"#4B2E83"}]',
  '/materials/world-universities/nju.svg',
  1,
  1,
  '["官方","高校","校徽"]'
);
