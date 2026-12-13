# 水流和招式特效

[首领与技能图集](../assets/art/boss-skills.webp) 由内置 ImageGen 按下方提示词生成，保留透明背景，用 FFmpeg 编码为 WebP。原画为 1254 × 1254 像素。前两排是八位地图首领的招式。第三排是小怪的横钳、落羽、黏液和龙王的紫色潮汐。第四排用于三种水泡能力和胜利奖杯。花盆寄居蟹的冲锋结合蟹钳图与方向箭头。

[场地绘制](../object-art.js) 将招式图案置于预警圈中，命中时放大至单格。锁定当前玩家的潮汐带有四个刻度。地面的阴影沿脚底和障碍物边缘绘制。[水流绘制](../splash-fx.js) 将每一格的四个相邻方向组合成连贯的水柱，每种形态按三倍分辨率缓存。回声泡淡化整格水柱，避免交汇处的白沫过亮。[表情与队徽](../hero.js) 使用矢量轮廓。

## 图集提示词

```text
Use case: stylized-concept
Asset type: Production game VFX icon atlas for an original Japanese family console water party game, RGBA transparent, high resolution SQUARE 1:1 canvas.
Draw an exactly 4 by 4 grid of SIXTEEN independent cartoon shapes. Respect the exact row order below. Each icon must be centered in its own equal square cell, separate and completely self-contained, with TRANSPARENT negative space between all icons. Occupy about 75 percent of each cell height and width. Background fully transparent, no panels, no grid line, no stickers, no badges, no text, no numbers, no extra objects, no white edging, no characters. These will be cut apart and used as strikes and equipment in a real game.
Style: luminous, clean and fun 2D Japanese game cel art, simple graphic shapes and round puffy forms, smooth consistent dark blue-gray thin contours, two-tone shading and a few large shiny ivory highlights from upper left. Cheerful and bright. Legible when very small. Solid curving comic motion gestures. No painterly textures, no pixel art, no glow, no speckling, no tiny details, no soft shadows on ground.
ROW 1, left to right:
1. A large PINK five-petaled Japanese cherry blossom with one or two whirling pink petals.
2. A big BLUE crashing ocean wave with foam and a small navy ship anchor riding it.
3. A white lily of the valley flower with two upside-down white bell shaped blossoms on a curvy stem and two lime green leaves.
4. A round scarlet Japanese taiko festival drum with cream top, yellow starburst impact accent.
ROW 2, left to right:
5. Three chunky light CYAN ice crystals erupting up at once, snow white facets.
6. Three sharp dark slate rock shards thrusting up from a crack with glowing yellow geometric lines on their faces.
7. A pink PEACH fruit with a leaf and two orange curved speed streaks sweeping around it.
8. A bold twisting vermilion flame with yellow core and two sparks.
ROW 3, left to right:
9. A bright orange crab claw pincer with a short round wrist, open and snapping to the right. Only one claw.
10. A singular sky blue-white pointed feather at a jaunty diagonal, inky blue spine.
11. A glossy puddle of mint emerald slime with two shiny green goo bubbles, no eyes.
12. A powerful burst of three angular PURPLE magic water spikes spraying up with a white center and a few purple droplets.
ROW 4, left to right (power-up icons):
13. A single adorable fresh bright GREEN leaf diagonally tilted, shiny with a short bent stem.
14. A single polished lavender PURPLE water droplet hovering above two purple concentric water ripples.
15. A round BLUE water bubble streaking to the upper right with three orange speed lines trailing behind it.
16. A simple radiant GOLDEN first-place victory trophy cup with two rounded handles and an embossed star.
Keep all sprites separate and avoid clipping. All 16 are distinct, NO TEXT or dividers.
```
