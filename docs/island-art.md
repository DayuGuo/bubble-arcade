# 夏日海岛 · 美术制作记录

[首页实机图](splash-title.webp) · [十张明信片](splash-picker.webp) · [九张实战地图](island-maps.webp) · [怪物和首领](island-creatures.md) · [招式与水流](island-effects.md)

本版以夏季海岛旅行海报为主题。首页的卷卷正冲出浪头，一一在后面追赶。浪花留白，阴影带有印刷网点，选中模式时出现一张两侧带缺口的黄色票。地图周围保留当地的地标，棋盘内部只放浅色方格。

## 图集和显示

- 两张首页插画分别用于横屏和竖屏。标题字、模式图标和菜单独立排版。手机、平板与电脑使用同一套道具。
- 九张场地底图均为 1536 × 1024，按场地白边分成九块。中心区域依照实际格数缩放。棋盘采用 64 × 54 的投影格，渲染缓存最高为两倍密度。详见 [world-art.js](../world-art.js) 和 [draw.js](../draw.js)。
- 选图界面与首页的十张明信片打包为 2 列 5 行的 [WebP 图集](../assets/art/map-previews.webp)，每幅 384 × 216。终章有自己的月夜插画，选图不依赖战斗角色的加载。
- 两张 1122 × 1402 角色图集提供 32 幅全身画。每行对应一位角色，每个姿势以鞋底定位。转向、放泡、落地和被困的坐标见 [actors-art.js](../actors-art.js)。道具、水泡和障碍物的边界见 [object-art.js](../object-art.js)。

## 原画与生成提示词

插画均使用内置 ImageGen 生成。透明图层保留 Alpha 通道，使用 FFmpeg 打包并编码为 WebP。下方按生成步骤列出完整提示词和参照关系。底稿仅供下一步生成使用，游戏直接加载定稿。怪物和特效的提示词分别记录在本页顶部链接的两个文件里。上一版留在[夏日水战记录](summer-art.md)。

### 早期构图与服装参考

<details>
<summary>展开提示词</summary>

```text
Use case: illustration-story
Widescreen 16:9 horizontal original key art for a charming modern Japanese water balloon party videogame with BOLD INTENTIONAL WHITE SPACE. A beautiful DESIGNER ILLUSTRATION on solid warm white paper. Storybook flat key visual with unmistakable joyful silhouettes. No words, no letters, no UI, no copy, no border. Left 45% of page completely empty solid white reserved for added game menu, NOT blue. No elements on the left. On RIGHT half only a gorgeous freeform illustration burst of turquoise ocean and sea-foam splash, shimmering summer sunlight, a few tiny graphic yellow and cyan stars, 3 or 4 transparent bubbles, some pastel white cloud puffs, in distance a tiny sailboat, a small tropical island with red lighthouse on turquoise bay in the lower right. Clouds and water break out into WHITE around all the illustration's edges. The abstract sky behind the main character is a soft light cyan rounded patch. No rectangular picture boundaries.
Hero on right is an exuberant original chibi young adult party game mascot with huge round head in a BRIGHT TOMATO RED puffy bear hoodie with round ears, black bangs, yellow swimming goggles with sky blue lenses perched on TOP of hood. Joyful grin, winking at the viewer, one huge deep blue eye and small peach rosy cheeks, sports zip top with little gold whistle, tiny navy shorts, white & red sneakers. They leap joyfully from the sea, one shoe kicking forward, throwing a big round glossy translucent swimming-pool-blue water balloon with two adorable small oval eyes, tiny smile and tied nozzle toward the viewer. A much smaller pal in a royal blue pointy cat hoodie with yellow scarf is jumping from a splash in the distance at far right.
Hero fully visible occupies 69 percent of image HEIGHT on the right; their face centered on x=74% y=37% and large water balloon at x=54% y=52%. Do not crop hero or ears. White breathing room above, below, and to the left. Bold and clean. A little bit of bubbly swirled sea can curl across the BOTTOM RIGHT edge. Key focus is the big character and balloon, novel silhouette and expressive motion. The mood is relaxed, stylish, adorably fun and chic.
Original premium Japanese cheerful console game art direction. Thin, smooth colored ink lines (deep marine-indigo outlines), rich cel-shaded soft satin highlights, very soft lavender bounce shadows, clean broad colour grouping, graphic cheerful simplicity. Feel like beautifully drawn rounded collectible toys. Vivid, light, airy, fun. Designer quality. Intentional negative space. No pixels, no black lines, no gritty details, no 3D render, no photographic textures, no existing franchises, no logos or numbers.
```

</details>

### 横屏海报

[breaker.webp](../assets/art/breaker.webp) · 参考图为早期构图与服装参考。

<details>
<summary>展开提示词</summary>

```text
Use case: illustration-story
DESIGN A FRESH ORIGINAL JAPANESE SUMMER TRAVEL POSTER on PORCELAIN WHITE. LANDSCAPE 16:9 frameless bleed. New composition dramatic change from reference; use it only for character costumes. The LEFTMOST 43 percent of the entire picture MUST BE ENTIRELY EMPTY, pure white negative space without drawing, no elements at all. Center the WHOLE illustration in the rightmost 57% of the page with some white at top and bottom.
A witty sophisticated and graphic flat spot illustration for a 1960s Japanese illustrated picture book reinterpreted as a modern Japanese indie game. Mesmerizing unique composition. Make a kinetic diagonal S-curve of turquoise water where friends are outsmarting each other in a water fight on a comically small summer island in Japan. MAIN SUBJECT large girl in a tomato-RED BEAR-EARED hood with yellow swimming goggles resting on forehead and navy shorts, short bob with straight black bangs, red and white canvas sneakers. In a running leap, barefoot-like exaggerated kick with white sole showing, sporty and exuberant grin of mischievous determination as she aims an adorable clear blue eye-dotted water balloon AT HER FRIEND. She is closest to viewer on RIGHT and faces LEFT, seen from low three quarter. Her pal, half her size, in royal BLUE pointy cat ear hood and yellow scarf, bounding away at left of the illustration at x=51%, looking BACK at her while holding a smaller blue water balloon, splashing through the swirling curling turquoise breaker. An orange life ring and a rubber duck drift by. Water is a solid, graphic ultramarine & turquoise swooping wave with white foam bursting at their feet, forming an irregular organically shaped island-vignette where the negative spaces tell the story. At the back a TINY red and white striped seaside lighthouse, the red disc of a setting sun, flat shoal of fish and two navy strokes like gulls overhead. Keep everything within or around the wave. Unpainted background, absolutely pure white, NO blue sky panel.
Style and craft: screen-printed colors and bold silhouettes, graphic negative shapes, DELIBERATELY SIMPLE chibi faces with dot eyes, rosy circular cheeks, character animation appeal. Wiggly hand-inked dark marine contours, sunny and carefree. Limited five-ink palette of warm vermilion red, indigo navy, sky blue, turquoise, dandelion yellow, white paper, hint of peach in skin. Organic drybrush grain and a little halftone on shadow planes, purposeful, confident and spare. Lots of WHITE SPACE. Absolutely NO gloss, NO highlights in eyes, NO 3D, NO gradients, NO standard anime, NO glints, no sparkles. No characters copied from other media, no words, no type, no frames, no UI.
```

</details>

### 竖屏插画

[breaker-mobile.webp](../assets/art/breaker-mobile.webp) · 参考图为横屏海报。

<details>
<summary>展开提示词</summary>

```text
Use case: identity-preserve
Mobile key art. Isolate the cartoon spot illustration from this poster for use on a phone. Change canvas to SQUARE, with condensed portrait-friendly composition. Maintain the exact print style, composition, both characters, happy faced round water balloon, little red sun, red & white lighthouse, duck and turquoise ocean. Reposition elements ONLY to fit the new square canvas. Remove the empty left half, so the joyous illustration alone fills the square. Put the red bear and her water balloon in foreground on right kicking towards the viewer and the little blue cat leaping at center left. Organic vignette surrounded by clean pure white background on all sides. Do not crop any ears or feet. Let the whole vignette occupy 96% of the area. Screen-printed, hand inked, tiny misregistration, playful Japanese travel poster, no gradients, matte flat ink. No type, no logos, no border, no UI.
```

</details>

### 标题字

[wordmark.webp](../assets/art/wordmark.webp)

<details>
<summary>展开提示词</summary>

```text
Use case: logo-brand
One bespoke compact hand-lettered TWO LINE typographic logo made of chunky playful English letterforms for an original Japanese summer water party game. TRANSPARENT BACKGROUND, clean cutout. Two lines of uppercase English letters, exactly "BUBBLE" on first line and "ARCADE" on second line, both lines same width. No subtitle. Wide 1.8:1 canvas, fit logo tightly with small transparent safety margin. Beautiful retro Japanese aquatic sports club visual identity, 1970s surf graphic, unconventional whimsical type, simple very graphic rounded lettering as if cut out of thick colorful paper with solid vibrant flat silkscreen inks. Designed by a top Tokyo lettering artist. Slight forward slant, gently rising baseline, lovely organic rhythm and bouncy compact spacing. The 6 tightly spaced jumbo upper line letters "BUBBLE" are bright swimming pool blue with thick navy blue extruded shadow only on lower edge. The 6 lower line letters "ARCADE" are very deep marine navy with no outline or shadow, same solid weight as top row. A tiny vivid red water balloon mascot with two navy dot eyes and a tiny tied top, nestled in upper right at the end of the word Bubble. Two small solid turquoise water splashes at upper left. A quick blue wave underline with two organic white wave crests at bottom. Strong graphic shapes, minimal, iconic, distinctive and airy. No other text. No badge, no border, no neon, NO gradients, no glints or gloss, no elaborate illustration, no glows, no white outline, no chrome, no 3D. Only blue, dark marine navy, red accent, turquoise and white in negative space.
```

</details>

### 角色与胜利动作

[cast.webp](../assets/art/cast.webp) · 参考图为横屏海报。

<details>
<summary>展开提示词</summary>

```text
Use case: stylized-concept
Use reference only for two CHARACTER DESIGNS and ink style. Draw a TRANSPARENT BACKGROUND sprite atlas, a 4 by 4 exact grid of 16 separate full-body chibi cartoon character cels for our original Japanese water balloon party game, one character per cell. These are four mascots showing their costumes from all sides. Each of 4 ROWS shows one different character. Each COLUMN shows the SAME POSE for all characters. Regular spacing with a clear 12% empty gutter. All stand on same foot line in each row. Portrait 4:5 sheet.
Every row from left to right has these poses: Column 1 Fully FRONT facing standing with arms at sides, relaxed smiling face, open eyes. Column 2 RIGHT FACING SIDE PROFILE running mid-stride, one eye visible. Column 3 fully facing BACK away from us, showing back of hood with hood ears, no face visible. Column 4 fully FRONT facing with happy eyes closed in a joyful jumping action pose, both hands up. ALL show full body head to feet, include shoes.
Four original chibi young adult competitors with adorable huge round hooded heads and tiny sporty bodies, happy big dark blue oval eyes, tiny noses and pink blush, tiny hands, bright zip-up hoodies, navy shorts and matching sneakers. Row 1: black bangs, bright tomato red round BEAR-eared hood, with yellow pool goggles and cyan lenses perched on the TOP of hood. Row 2: chestnut bangs, royal BLUE pointed CAT ear hood, yellow neck scarf. Row 3: dark hair, lemon YELLOW chick hood with tiny orange beak on forehead. Row 4: dark hair, leaf GREEN frog hood with two round frog eyes sticking up on the top.
Delightfully expressive hand-printed retro Japanese children's book style. Simple DOT eyes and rosy circle cheeks, dark indigo ink outlines, bright solid color paper shapes, simple 1 layer shadow with a little halftone on one side. Very SHORT and CHUBBY, round oversized hood is 68% of the body HEIGHT, cute small body and short stubby legs and feet. Bright primary costume colors. No background, no border, no text, NO cast shadows, NO floor, no scenery, no water, no props, no split lines. Keep each character well separated from the others. Match the exact main character design from reference, including the whistle.
```

</details>

### 步态与被困动作

[stride.webp](../assets/art/stride.webp) · 参考图为角色与胜利动作。

<details>
<summary>展开提示词</summary>

```text
Use case: identity-preserve
Create the SECOND animation sprite sheet for this game. Image one is the EXACT resuable character costume and style guide. Same 4 columns by 4 rows of the same four characters. True transparency, 16 distinct player sprites. Same scale and same costumes, expressions are natural. Show a different set of POSES:
Every row follows these 4 NEW poses in this order:
Column ONE: facing EXACTLY RIGHT in side view profile casually STANDING still with arms at sides, feet together, not running.
Column TWO: Fully FRONT VIEW, RUNNING TOWARDS us with left knee lifted, opposite arm raised, visible sole, one leg UP and one leg DOWN. Both eyes open.
Column THREE: Fully BACK VIEW, RUNNING AWAY from us facing back, one foot kicks up behind and one foot down, NO face.
Column FOUR: FRONT VIEW sitting down on the ground, seated feet out in front, hands down, eyes scrunched closed, mouth small worried or surprised, like being stuck in a bubble, but DO NOT include the bubble.
Four original chibi young adult competitors with adorable huge round hooded heads and tiny sporty bodies, happy big dark blue oval eyes, tiny noses and pink blush, tiny hands, bright zip-up hoodies, navy shorts and matching sneakers. Row 1: black bangs, bright tomato red round BEAR-eared hood, with yellow pool goggles and cyan lenses perched on the TOP of hood. Row 2: chestnut bangs, royal BLUE pointed CAT ear hood, yellow neck scarf. Row 3: dark hair, lemon YELLOW chick hood with tiny orange beak on forehead. Row 4: dark hair, leaf GREEN frog hood with two round frog eyes sticking up on the top.
Each cell contains only ONE full character. Place each fully inside an individual cell with even clear TRANSPARENT spacing between each sprite. No cast shadows, text, props, floor, borders, decorations or visible grid. Keep ABSOLUTELY SAME unique Japanese silkscreen style, dot eyes, rosy cheeks, navy contours, flat ink blocks as the reference.
```

</details>

### 模式、道具和红心

[badges.webp](../assets/art/badges.webp)

<details>
<summary>展开提示词</summary>

```text
Use case: stylized-concept
Make one production transparent square sprite sheet for an original summer water-balloon game, 1536px x 1536px. Exactly three columns by three rows icons, perfectly regular grid with balanced generous transparent gutters (this is very important). Each isolated sprite is centered within its own cell and fills 77 percent of cell width or height. NO BACKGROUND, NO cast shadows, NO floor, NO outlines outside the art, no extra elements, no dividers.
Witty 1970s Japanese swim club stationery graphic icons, clear bold silhouettes and limited color block screenprint colours with gently wobbly ink-blue contours. No shading beyond one flat shadow. Each object is slightly different in tilt, simple and unmistakable even at 26px.
Row 1, three separate exciting dance-like action icons, with NO base. (1) Two jolly blue and red WATER BALLOONS with knotted tops, black dot eyes and a playful grin colliding with a small golden impact flare between them. (2) A red bear-eared swim hood with yellow goggles and a round BLUE cat-eared swim hood side by side, smiling as a duo, little faces. (3) A miniature tropical island, a single big palm tree, little red pennant and turquoise wave, yellow sand.
Row 2. A set of three collectible round thick cream enamel pin icons, matching neat ivory edge and deep indigo slim outer rim, single color vibrant inlay, glyphs as BIG as possible. (4) Dark cyan large round badge with large white, outlined dark blue "+1" lettering, ONLY +1; (5) Mint green enamel disc with fat round dark navy cartoon bomb with short lit cord; (6) orange enamel disc with a blue running shoe with white wing.
Row 3. (7) Same sized round enamel pin as middle row, slate gray with a vivid bright blue medieval shield, (8) same enamel disc, pink with large diagonal silver sewing needle with eye; (9) One singular big plump red heart with one small shine, NO disc or base on the heart.
Original premium Japanese cheerful console game art direction. Thin, smooth colored ink lines (deep marine-indigo outlines), rich cel-shaded soft satin highlights, very soft lavender bounce shadows, clean broad colour grouping, graphic cheerful simplicity. Feel like beautifully drawn rounded collectible toys. Vivid, light, airy, fun. Designer quality. Intentional negative space. No pixels, no black lines, no gritty details, no 3D render, no photographic textures, no existing franchises, no logos or numbers.
```

</details>

### 九张地图明信片

[map-previews.webp](../assets/art/map-previews.webp) · 参考图为横屏海报、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: illustration-story
A 3 by 3 CONCENTRATED COLLECTION OF NINE MINIATURE JAPANESE TRAVEL POSTCARD ILLUSTRATIONS with no text. ONE 16:9 landscape canvas containing a perfect grid of THREE ROWS and THREE COLUMNS, cut horizontally at 33.3% and 66.7%, vertically at 33.3% and 66.7%, each of the nine illustrations is 16:9 LANDSCAPE. No dividers, frames, no gutters, no margins. Nine tiny panels, edge-to-edge. Art style of images as reference only. Scenes are NEW. No characters. No empty play fields. These should read like a 1960s series of artisanal silkscreen commemorative postage stamps. A few strong graphic shapes, confident and simple reduction in every panel, one iconic element VERY BIG in each picture, dark navy contours, weathered print dot shadows, flat spaces dense pigment, limited bright Japanese ink palette. Keep main focal point of each illustration CENTERED in each cell.
ROW ONE LEFT: Japanese red footbridge over a turquoise stream between two large flowering pink cherry trees. MIDDLE: A red/white striped lighthouse with one white gull, against sky blue ocean. RIGHT: mint-cream conservatory of glass and giant leaf and daisies, leaf GREEN.
ROW TWO LEFT: Japanese summer festival lanterns and striped food stall awning at sunset, red and apricot. MIDDLE: a large pink coral and tropical fish in the blue ocean above creamy sand. RIGHT: red A-frame mountain hut with droopy frosted pine trees in a snowy white and azure mountain landscape.
ROW THREE LEFT: broken classical Greek stone columns and trailing vines against lavender sky, aqua sea. MIDDLE: large pink peaches on tree in orchard by a pink gingham stall. RIGHT: red brick glowing lava kiln with a smoky chimney, anvil and orange lava, deep PURPLE evening sky.
Graphic two-dimensional illustrated landscapes; no gloss, no pixels, no gradients. NO TYPE.
```

</details>

### 终章明信片

[map-previews.webp](../assets/art/map-previews.webp) · 参考图为sea-dragon.webp、九张地图明信片。

<details>
<summary>展开提示词</summary>

```text
Use case: illustration-story
Draw one single 16:9 landscape illustration as an extra tenth postcard for the reference travel stamp series. The FIRST reference shows the character's model sheet. Choose ONLY ONE ORIGINAL turquoise baby sea dragon from that sheet with ONE cheeky white fang, two golden horns, gold crown marking, mint green ears and one curled tail. The SECOND reference is the silkscreen art style guide for this series. In the result I want exactly ONE panoramic screenprinted scene, one dragon only, no labels or panels or frames. Dramatic large closeup, turquoise dragon rises out of turquoise and navy breakers with a confident grin and one white fang, mischievous, facing left, a large golden yellow full moon behind him and a deep INDIGO PURPLE night sky. He fills the frame, very easily readable as a tiny stamp. Clean and graphically inventive Japanese 1960s silkscreen postcard, rough weathered halftone dot shadows, flat pigment on paper, deep navy contours. No type in the art. No grid. NO margins.
```

</details>

### 庭院障碍和水泡底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use case: stylized-concept
Make one production transparent square sprite sheet for an original summer water-balloon game, 1536px x 1536px. Exactly three columns by three rows icons, perfectly regular grid with balanced generous transparent gutters (this is very important). Each isolated sprite is centered within its own cell and fills 77 percent of cell width or height. NO BACKGROUND, NO cast shadows, NO floor, NO outlines outside the art, no extra elements, no dividers.
The reference is the visual style of the game world ONLY. Ignore its contents and composition. Create exactly nine chunky playful foreground items. High readability even at 48px. Single large faces on the water balloons. No badge borders, floor shadows or extraneous accents. Straight-on facing front, viewed a little from above, orthographic no side faces, 76% front, 24% top.
Row 1: a squat softly rounded cube of smooth light periwinkle seaside stone with a soft bevel and two small chips; a simple square warm caramel wooden crate with three vertical planks and horizontal top and bottom slats, NO cross; matching brighter honey crate with two planks in a bold X across front.
Row 2: a lush round square-shaped mint-green hedge cluster with three big white daisy flowers on the top; a round cluster of big blush pink hydrangea flowers with dark green leaves at base; a handful of 4 sharp honey brown wooden splinters bursting apart as a group in cell 6.
Row 3: one big round turquoise water balloon translucent jade blue with single tied neck on top, a small smiling face consists of two small oval ink blue eyes and a tiny smiling mouth, a simple small white reflection; a second same aqua water balloon with CLOSED EYES and puffy cheeks holding breath; third same balloon now RED CORAL with tightly scrunched closed eyes and trembling mouth. Large and exaggerated animations of a simple joyful mascot!
Original premium Japanese cheerful console game art direction. Thin, smooth colored ink lines (deep marine-indigo outlines), rich cel-shaded soft satin highlights, very soft lavender bounce shadows, clean broad colour grouping, graphic cheerful simplicity. Feel like beautifully drawn rounded collectible toys. Vivid, light, airy, fun. Designer quality. Intentional negative space. No pixels, no black lines, no gritty details, no 3D render, no photographic textures, no existing franchises, no logos or numbers.
```

</details>

### 主题障碍底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use case: stylized-concept
Make one production transparent square sprite sheet for an original summer water-balloon game, 1536px x 1536px. Exactly four columns by FOUR rows icons, perfectly regular grid with balanced generous transparent gutters (this is very important). Each isolated sprite is centered within its own cell and fills 77 percent of cell width or height. NO BACKGROUND, NO cast shadows, NO floor, NO outlines outside the art, no extra elements, no dividers.
Draw SIXTEEN isolated distinct thumb size gameplay props, bold ultra simple silhouettes, made to fit one square each. Reference is STYLE ONLY. Use the large clean forms and bright color palette. Straight-on, orthographic, seen slightly from above, front and top visible, no sides. Each a charming little hand-illustrated toy. Limit to 3 shades per color, few accents.
FIRST ROW: (1) blue steel harbor bollard with chunky tan rope on square base, (2) honey wooden barrel with blue hoops, (3) short round white stone water fountain, (4) square trimmed leafy bush of mint with small yellow flowers.
SECOND ROW: (1) short square cinnabar red pillar with a miniature peaked blue ceramic roof, (2) low basket full of orange fruit, (3) rounded turquoise reef rock with one pink shell at base, (4) orange and pink coral formation.
THIRD ROW: (1) a blue boulder with snow cap, (2) single snow covered fir tree, (3) short carved ivory greek column with moss, (4) orange decorative amphora with handles.
LAST ROW: (1) small wooden cider press, (2) peach fruits on a leafy green shrub, (3) dark purple rock with orange cracks, (4) metal brazier with small fire inside.
Original premium Japanese cheerful console game art direction. Thin, smooth colored ink lines (deep marine-indigo outlines), rich cel-shaded soft satin highlights, very soft lavender bounce shadows, clean broad colour grouping, graphic cheerful simplicity. Feel like beautifully drawn rounded collectible toys. Vivid, light, airy, fun. Designer quality. Intentional negative space. No pixels, no black lines, no gritty details, no 3D render, no photographic textures, no existing franchises, no logos or numbers.
```

</details>

### 庭院障碍和水泡

[summer.webp](../assets/art/summer.webp) · 参考图为庭院障碍和水泡底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is a sprite atlas to be edited. Second is a sample for STYLE ONLY. Redraw the exact 9 sprites in the FIRST image using the visual style of the SECOND, an illustrated Japanese travel postcard. Match every subject and its exact position, shape, scale and spacing in the FIRST image. 3 columns by 3 rows. Keep box one as stone, box two clear wooden slats and only box three with an X. Make the first two water balloons brilliant swimming pool BLUE, the third vermilion RED, with just ONE small glint each. Chunky silhouettes and deep marine-blue hand-inked lines, bold fresh colors and tiny patches of halftone in shadow, mid-century Japanese beach graphic. Matte flat tones, no gradients. Simplify detail. Each sprite should be very clear even at 40px high. No background, no sky, no scenery, no added objects, NO scenery from the second image. All cells and gutters between sprites are genuinely transparent, no drop shadows or floor, no words or UI.
```

</details>

### 主题障碍

[objects-biomes.webp](../assets/art/objects-biomes.webp) · 参考图为主题障碍底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is a sprite atlas to be edited. Second is a sample for STYLE ONLY. Redraw the exact 16 sprites in the FIRST image using the visual style of the SECOND, an illustrated Japanese travel postcard. Match every subject and its exact position, shape, scale and spacing in the FIRST image. 4 columns by 4 rows. Chunky silhouettes and deep marine-blue hand-inked lines, bold fresh colors and tiny patches of halftone in shadow, mid-century Japanese beach graphic. Matte flat tones, no gradients. Simplify detail. Each sprite should be very clear even at 40px high. No background, no sky, no scenery, no added objects, NO scenery from the second image. All cells and gutters between sprites are genuinely transparent, no drop shadows or floor, no words or UI.
```

</details>

### 春日庭院底稿

<details>
<summary>展开提示词</summary>

```text
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
SPRING COURTYARD. The field is a smooth, fresh, pale leaf-green grassy lawn, no stripes, no pattern. Surrounding it a wide turquoise canal with simple graphic white ripple dashes and a few floating cherry petals. A single vermilion Japanese arched footbridge spans the canal at right center. At the top left and lower right corner a fluffy blooming pink sakura tree with few big clusters of cottony blossom, a smaller tuft lower left. At the top right one compact Japanese sweet shop with clean blue awning and red lantern. A couple of small mint lily pads. Serene and cheerful. Very airy open water.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 海风码头底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
BREEZY HARBOR. The field is smooth and pastel mint seafoam, no stripes, no pattern. Around it a deep azure bay with simple white surface reflections, an iconic white and red striped lighthouse on big rocks at the upper right, a single small wooden sailboat with white and yellow sail at lower left, a short wooden dock on right with a red lifering, tiny scattered buoys. Quiet open sea.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 薄荷花园底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
MINT BOTANICAL GARDEN. Smooth pistachio green field. Around it a soothing mint garden surrounded by a few large, rounded glossy leaves, an iconic small arched turquoise glass conservatory with white framing and a soft mint glass roof at top right. Three very large whimsical white daisies with yellow centers at lower left, orange watering can at right, a few droplets. Plenty of still jade space around the edge.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 日落集市底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
SUNSET SUMMER FESTIVAL AT A MARKET. Smooth pale peach apricot sand play field. Honey and orange sun-kissed ground shading to pink in the perimeter only. Two small Japanese festival food stalls with red and vanilla striped awnings at the top right, a handful of hanging red paper lanterns on string at top left, a stall with cream striped awning and oranges on the bottom left, summer festival pinwheel on right. Warm and airy evening with room between things.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 珊瑚浅滩底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
CORAL COVE. The smooth field is soft light buttercream beach sand with only a hint of soft sun caustics, no other details in field. A wide border of pristine turquoise tropical ocean with graphic aqua white ripple lines, rounded stylized pink branch corals on smooth blue rock at upper right, large white shell and orange starfish at lower left, a short palm and its leaves in upper left, a few small shells right. Lots of empty sea.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 雪松营地底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
SNOWY CEDAR CAMP. The field is smooth icy pale powder blue pristine snow. Surround with softly curved snow banks. An iconic A-frame red cedar cabin with a warmly lit amber round window, thick snow on roof and chimney at upper right. A couple of small teal fir trees drooping with rounded snow at upper left, red sled against a little snowy pine on lower left. Sparse ice crystals. Airy and fresh.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 遗迹回廊底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
GARDEN OF MARBLE RUINS. Smooth muted pale lilac-grey limestone play field, no texture or pattern. Perimeter of shallow blue-green spring water. Two large broken ivory Greek columns holding up a small entablature with trailing green vines on top right. A few broken marble blocks and soft rounded jade foliage on top left, a toppled dark terracotta amphora and a very large green tropical leaf lower left. Bright daytime, peaceful open water.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 蜜桃果园底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
PEACH ORCHARD. Play field is a pastel light yellow-green lawn. Outer scenery soft orchard mint green grass with a tiny cream walkway. A very cute round tree laden with big peach-pink fruit and very simple green leaves at each opposing corner. One tiny wooden farmstand with a peach gingham canopy and a basket of round peaches at upper right, peach crates on lower left. Serene sunlit morning, generous empty space.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 熔岩工坊底稿

参考图为春日庭院底稿。

<details>
<summary>展开提示词</summary>

```text
Use reference as an exact template for layout and art direction only. Replace ALL scenery, colours and corner details for the new destination as below. Do NOT include sakura trees, any bridge or sweet shop. Keep the main blank rectangular playfield in the same place with same proportions. Charm of a hand-designed illustrated Japanese travel postcard told through a few simple graphic silhouettes. Big clean shapes, subtle dimension.
Use case: stylized-concept
A SINGLE complete horizontal 3:2 landscape background plate for a playable top-down tile game, high resolution 2048x1360, edge to edge, straight orthographic overhead camera looking down slightly from front.
CRITICAL LAYOUT. An absolutely EMPTY smooth rectangular play field occupies the center 74% width x 72% height. Keep its edges perfectly horizontal and vertical, no perspective, no tilting, a nearly square corner radius, no grid or visible paving pattern in the field. Only a VERY narrow smooth ivory coping trim along the outer edge. No scenery inside. The field is a flat pastel mid-light tone with an occasional tiny tonal glint at the edge. Leave it uninterrupted and blank inside; all game elements will be placed later.
Only in the thin remaining border, build the following world, exactly as described:
VOLCANIC HOT SPRING WORKSHOP. A smooth muted lavender clay play field, soft and light. A playful little island workshop nestled among bright orange molten lava with simple golden yellow ripples. A very cute round red brick smelting kiln with small chimney and warm orange glowing arched opening in the top right. A few groups of chunky indigo basalt rocks with vibrant orange crevices lower left. One neat little anvil on right. Clear atmospheric light, light copper and sky blue, breezy rather than dark.
Avoid over-detailing. A FEW selected large iconic set pieces along the periphery with soft shadows and plenty of breathing room, interspersed with generous tranquil space. Keep upper middle, bottom edge and left middle especially quiet. Do not ring the arena with dense ornaments or trees. Outer scenery continues off the edge of the canvas. No horizon or sky, not a floating island.
Premium original Japanese family party videogame art direction. A bright, charming little holiday diorama. Clean simplified hand-drawn 2D cel illustration of puffy rounded toy forms with beautiful smooth contours, soft satin surfaces, deep teal-blue colored outlines thinner in background, crisp broad highlights from upper left and restrained soft lavender-blue contact shadows. Polished colour blocking with sunny pastels, fresh turquoise and ivory, a few concentrated brighter coral and golden accents, delightful and airy with generous MA (intentional empty space). Sophisticated editorial restraint, uncluttered graphic silhouettes. Never gritty, dark or busy. No pixels, no stippling, no texture noise, no black outlines, no type, no logos, no UI, no people, no characters, no watermark.
```

</details>

### 春日庭院

[shore.webp](../assets/art/shore.webp) · 参考图为春日庭院底稿、横屏海报。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
Reference 1 is the working sprite for a game level. Preserve exactly its layout, dimensions, proportions, hand placement of all 4 decorations and the white edging around blank playfield! Reference 2 is STYLE ONLY (no humans, balloons, text or logos to be added). REDRAW the artwork of Reference 1 in the tactile flat offset screen-printed bold style of Reference 2. Use organic dark indigo hand-drawn line work on the border scenery, INKED color shapes, halftone shadows, vivid vermilion and turquoise pools of color, graphic white wave lines and white spots of foam. Radiant mid century Japanese children's illustrated summer travel poster. The scene should feel like a lovingly handmade screenprint on thick paper. Give the edge elements handmade whimsical detail, asymmetry, personality and dynamism. Not a vector icon, not a realistic painting. NO gradients or gloss. Clean high resolution.
The entire rectangular playable lawn in the middle must remain clear plain muted pale light-green, NO waves or branches over the white trim whatsoever. Keep the EXACT thin white border intact and the SAME empty area. Surround with water, one candy kiosk, a scarlet curved bridge, floating petals, cherry trees, and a few silver fish only in the water. Allow plenty of open space. No border around the image itself. Maintain 1536x1024 horizontal orientation. No type.
```

</details>

### 海风码头

[world-harbor.webp](../assets/art/world-harbor.webp) · 参考图为海风码头底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Harbor. Keep sea BLUE. Hero striped lighthouse. A sailboat, a buoy, a couple of navy and ivory ink seagulls and a little pier. Blank playing field inside edge must be plain smooth very light MINT green-blue.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 薄荷花园

[world-garden.webp](../assets/art/world-garden.webp) · 参考图为薄荷花园底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Mint botanical garden. A glass greenhouse, an orange watering can, daisies, a single bumblebee seen from above with a loose dashed flight path among the daisies. Plain soft pastel bright pistachio playing field.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 日落集市

[world-market.webp](../assets/art/world-market.webp) · 参考图为日落集市底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Sunset market lantern festival. Keep the two very specific Japanese festival booths on a bright sandy orange background and the red-white pinwheel, maybe the shadow of a paper lantern. No water, no additional food or trees. Change the playing field from green to a PLAIN light buttery peach apricot pastel.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 珊瑚浅滩

[world-reef.webp](../assets/art/world-reef.webp) · 参考图为珊瑚浅滩底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Tropical coral cove, a palm tree, a starfish and big coral, with a couple of navy ink fish and white foam OUTSIDE the rectangle. Keep the inner playing field plain pale VANILLA SAND.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 雪松营地

[world-snow.webp](../assets/art/world-snow.webp) · 参考图为雪松营地底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Cedar camp. Keep the red A-frame cabin, steaming chimney, red sled and two snow-covered pines. Tiny dotted tracks in snow, snowflake or two. Keep the inner playing field plain soft pastel light cool arctic BLUE.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 遗迹回廊

[world-ruins.webp](../assets/art/world-ruins.webp) · 参考图为遗迹回廊底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Greek marble ruins, white columns and broken pink urn, a little mint green ivy and one paper boat in the water outside the rim. Keep the blank playing field very light muted pastel wisteria.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 蜜桃果园

[world-orchard.webp](../assets/art/world-orchard.webp) · 参考图为蜜桃果园底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Peach farm. Keep the fresh peach roadside farm stand with red checkered awning, crates and fruit trees out at corners, one white butterfly flying. Soft pale chartreuse blank playing field.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>

### 熔岩工坊

[world-lava.webp](../assets/art/world-lava.webp) · 参考图为熔岩工坊底稿、春日庭院。

<details>
<summary>展开提示词</summary>

```text
Use case: style-transfer
First image is base artwork. Second image is ONLY for art style. Redraw the FIRST image in the same crisp hand-inked, screen printed style as the SECOND. Preserve the layout from FIRST. Do NOT import trees, bridge, shops, flowers or objects from the second. Preserve original positions and proportions of the empty field and peripheral landmarks!
Subject: Volcanic blacksmith workshop. Soft indigo purple rocky slopes and bright orange lava stream. A vivid red brick kiln with a small puff of smoke, little anvil. CHANGE inside playing field from green to a muted light LAVENDER GREY pastel.
Japanese 1960s travel picture book. Bright opaque matte silkscreen colour shapes, clean dark marine-ink hand contours, even halftone shadows, purposeful, spare, asymmetric little details on the outer band ONLY. Clean large areas with plenty of negative space. Absolutely no new border at the image edge. No gloss, no digital gradient shading. Unique playful personality. High resolution landscape 1536x1024.
Critical: leave the central blank rectangular field entirely clear, without any artwork or shadow. Thin WHITE trim around the playing field intact. No sky, type, people, characters, logo, words or UI.
```

</details>
