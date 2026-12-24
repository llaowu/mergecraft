-- 合并"中国高校校徽"和"合成世界第一的大学"为"中国名校合成"（13级，加入中山大学）
-- 生成时间: 2026-09-03

-- 删除原来的"中国高校校徽"素材包
DELETE FROM material_packs WHERE id = 'china-universities';

-- 更新"合成世界第一的大学"为"中国名校合成"（13级，加入中山大学）
UPDATE material_packs
SET name = '中国名校合成',
    description = '从中科大到南大，13所中国顶尖名校校徽合成游戏。合成升级感受名校进阶之路，最终合成世界第一的大学！',
    levels_data = '[{"level":1,"name":"中科大","imageUrl":"/materials/world-universities/ustc.svg","radius":13,"score":10,"color":"#003DA5"},{"level":2,"name":"同济","imageUrl":"/materials/world-universities/tongji.svg","radius":16,"score":20,"color":"#003D7A"},{"level":3,"name":"西安交大","imageUrl":"/materials/world-universities/xjtu.svg","radius":20,"score":30,"color":"#C8102E"},{"level":4,"name":"哈工大","imageUrl":"/materials/world-universities/hit.svg","radius":25,"score":40,"color":"#003D7A"},{"level":5,"name":"武大","imageUrl":"/materials/world-universities/whu.svg","radius":31,"score":50,"color":"#C8102E"},{"level":6,"name":"人大","imageUrl":"/materials/world-universities/ruc.svg","radius":39,"score":60,"color":"#A4193D"},{"level":7,"name":"复旦","imageUrl":"/materials/world-universities/fdu.svg","radius":49,"score":70,"color":"#003D7A"},{"level":8,"name":"上海交大","imageUrl":"/materials/world-universities/sjtu.svg","radius":61,"score":80,"color":"#C8102E"},{"level":9,"name":"浙大","imageUrl":"/materials/world-universities/zju.svg","radius":75,"score":90,"color":"#003DA5"},{"level":10,"name":"中山","imageUrl":"/materials/world-universities/sysu.png","radius":85,"score":100,"color":"#006633"},{"level":11,"name":"北大","imageUrl":"/materials/world-universities/pku.svg","radius":91,"score":110,"color":"#8B0000"},{"level":12,"name":"清华","imageUrl":"/materials/world-universities/thu.svg","radius":109,"score":120,"color":"#4B2E83"},{"level":13,"name":"南大","imageUrl":"/materials/world-universities/nju.svg","radius":129,"score":130,"color":"#4B2E83"}]',
    thumbnail_url = '/materials/world-universities/nju.svg'
WHERE id = 'world-universities';
