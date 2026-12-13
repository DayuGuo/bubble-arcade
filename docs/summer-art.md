# 夏日水战 · 美术制作记录

本版使用内置 ImageGen 生成九张原画，保留透明图层，用 FFmpeg 编码成 WebP。下方列出游戏里实际加载的文件和原始生成提示词。角色的落脚点与帧位置由 [actors-art.js](../actors-art.js) 记录，水泡和道具的取图范围见 [object-art.js](../object-art.js)。首页横竖屏各有一幅构图，由 [hero.js](../hero.js) 根据窗口比例选择。

主画面是四位队员、庭院和通用道具的风格参考。八组主题障碍以[旧版图集](classic-art/objects-biomes.png)为底稿，深潮龙王保留[原版](classic-art/sea-dragon.png)的轮廓和血量阶段。其他八张地图的底图、小怪、地图首领及部分水流和招式特效沿用经典版。地图缩略图与 README 里的道具图从游戏画布导出。

## 横屏主画面

[breaker.webp](../assets/art/breaker.webp)

```text
Use case: illustration-story
Create an exceptional full bleed 16:9 landscape key art illustration for a brand new Japanese action party game about water bubbles. Wide 16:9 poster, no words, no letters, no emblems, no UI. Stunning energetic masterful modern 2D anime cartoon with thick dynamic dark indigo outlines, cel shaded hard graphic shadows, vivid flat colors, crisp inky line work, bold silhouette, slightly halftone screen printed pop details in shadow, expressive polished key art that feels hand-illustrated by a leading Japanese game studio. Midday sunlight, summer joy, speed, splash.
COMPOSITION ESSENTIAL: Very right-heavy composition. Far LEFT 45 percent, the entire left side from top to bottom, is unoccupied clean cyan/turquoise blue expanse of open sky fading to sea blue with just subtle tiny sparkles, a couple small translucent bubbles and pale distant clouds at the bottom left. This is critical negative space for a game menu added later. Absolutely ALL characters and hero action on RIGHT half, never center.
On right, an exuberant and very cute original chibi human mascot kid, peach face, huge navy sparkling eyes, dark swoopy bangs, pink blush, winking, wide open cheerful laughing smile, wearing a bright saturated vermilion red glossy puffy hood with two round bear ears, a pair of yellow-rimmed swimming goggles with shiny blue lenses resting on TOP of the hood, a tiny red and ivory sporty jumpsuit, navy shorts, coral high tops with white soles. Giant head, tiny athletic body. Hero framed from hood ears to shoes, taking up 64% of the image HEIGHT, center of head at x=73% y=35%, bursting out over bright turquoise foaming waves on the right, mid-air kicking one sole forward with striking foreshortening, one arm extended toward viewer about to throw a HUGE shiny blue transparent spherical water-balloon with swirly bright white reflections, little tied nozzle and a simple happy face made of two vertical oval eyes on the water bubble. Bubble in FRONT of hero hand, centered around x=54%, y=55%, around 24% of image height in diameter. Dash of fizz, star flashes and droplets with strong white highlights. One other much smaller mischievous chibi competitor in a cobalt-blue cat ear hood with yellow scarf in the distance leaping through a splash on FAR RIGHT at x=91%, y=57%. These two characters in original sports costumes are the only characters.
A powerful curving turquoise wave with stylized white spray sweeps in from lower right corner under the hero's feet, curling up the right edge of the image, sunlight glitters, a few tropical island palms, small bright red & white striped lighthouse, sloped blue coastal town in the right distance. Sunny aqua summer sky, a few brilliant graphic white cumulus clouds framing the action on right. Warm yellow four-point glints. Vivid summery palette of bright sky cyan and swimming pool blue, white, cherry coral, lemon yellow, dark inky navy. Strong separation and hierarchy, charming & infinitely fun! Maintain clean blank sky space on the left. No title, no typography of any kind, no border, no cards, no crops on the hero face or bubble, no 3D, no pixel art, no photorealism.
```

## 竖屏主画面

[breaker-mobile.webp](../assets/art/breaker-mobile.webp)

```text
Use case: illustration-story
Recompose this existing original summer water party game key art into a TALL PORTRAIT 9:16 phone format, edge to edge illustration, no text or UI. Keep EXACT original character designs colors and linework, sunny cyan sky and expressive winking red bear hood chibi kid with yellow goggles and tiny blue cat hood rival. The big tied bright smiling blue water balloon dominates the foreground.
Crucial positioning: Red kid's BIG face in TOP RIGHT third, center x=71% y=27%, top of goggles at y=12% with sufficient blue sky above. Red kid bursting out toward viewer posing EXACTLY like reference. Put large expressive smiling blue water balloon on LEFT center, x=32%, y=41%. Blue cat child is really tiny in middle distance to left at edge. A few white cumulus clouds. Leave top LEFT corner as a big empty area of bright clean CYAN sky to add title later. Characters grouped in upper HALF. Lower half is an aqua blue wave flowing down to the bottom edge, white sea foam along the sides and a quieter blue central area for menu, a few four point stars and translucent bubbles, with no objects or people in the lower 42 percent. Exact same saturated palette, thick deep indigo ink outlines, cel shading and dramatic dynamic summery pop. Never add any text or UI, no mockup, no framing, no text at all.
```

## 标题字

[wordmark.webp](../assets/art/wordmark.webp)

```text
Use case: logo-brand
Draw an isolated, tight, stunning custom illustrated wordmark/logo for a modern Japanese water-splash themed party video game. Transparent background, wide landscape 3:2. Exact words "BUBBLE" as the TOP line, "ARCADE" as the BOTTOM line. Readable 6 letters each line. No other text. THE LETTERING ITSELF IS THE LOGO. HUGE chunky, friendly, playfully irregular, inflated extra heavy block bubble caps, fat strong distinctive shapes, slightly italic tilting up to the right, staggered letter sizes, tightly interlocked, super legible. Two lines same width, almost touching. Top letters glossy pure white with icy light cyan-blue flat shadows on their lower portions and subtle small highlight shines, bottom letters vivid sunny yellow with warm mango orange cel shadow. All letters feature a very bold super dark midnight navy blue outline and strong navy chunky 3D comic offset to lower right, with a thin crisp ivory white cutline sticker border all the way around. Custom hand lettering, polished professional vector-like 2D cartoon cel shading, crisp outlines, high energy. Two tiny bright blue splashing water droplets emerging from the upper left of first B, ONE small glossy aqua water bubble with a simple sweet face (two dark navy vertical oval eyes and a little smile) nestled just at the outer upper right edge of the last E in BUBBLE. A small bright yellow four pointed star glint on the side. Compact, cool, charming, logo should occupy the entire frame, some small breathing room around contour so no clipping. ABSOLUTELY NO background, no large background shape, no ribbon, no subtitle, no frame, no other words, no numbers, no photoreal, no texture or noise, no pixelation, no blur, no cropping, no characters other than the tiny illustrated bubble.
```

## 四位队员

[cast.webp](../assets/art/cast.webp)

```text
Use case: stylized-concept
Use attached poster as design reference for red and blue chibi players. Create a high quality 2D video game character SPRITE ATLAS on completely TRANSPARENT background. Exactly 16 small full-body figures, an absolutely regular FOUR ROWS x FOUR COLUMNS grid, upright portrait 4:5 canvas. No grid lines. 4 skins in ROWS and 4 poses in COLUMNS. No perspective skew, same character scale. Each doll should be centered within an equal cell with CLEAR GAPS between each figure. Ensure all feet and ears fit inside the canvas with margins. Super-deformed cute chibi, a big round oversize animal hood and anime face, head 65% height, tiny body 35% height. Dark thick indigo contour, very crisp simple 2D vector-like cel shading with strong colors and bright rim highlights, not pixel art. Leading Japanese handheld game quality. No props, no objects, no water, no ground shadow, no weapons, no words or symbols behind characters.
COLUMNS read left to right and apply to EVERY row:
1. Full body, standing still facing FRONT smiling with both eyes open.
2. FULL SIDE profile running toward RIGHT (we see just one eye), stepping out with leg.
3. Walking away UP, BACK VIEW of the hood, no face, a tiny backpack on back.
4. FRONT VIEW jump with happy laughing closed eyes, little arms raised celebrating!
ROWS from top to bottom, each row one character repeated in these four poses.
Top ROW 1: PEACH FACE HUMAN chibi child in a bright vermilion RED round BEAR-eared hoodie with golden goggles with shiny blue lenses resting ABOVE the forehead on top of hood exactly like poster, short black bangs, white trim and red sneakers.
ROW 2: child with chestnut brown bangs in deep azure BLUE pointy CAT ear hoodie with a yellow neckerchief and blue shoes.
ROW 3: child with dark brown bangs in bright buttercup YELLOW little chick hood with a tiny orange beak ON FOREHEAD, and orange feet sneakers.
ROW 4: child with dark bangs in minty bright leaf GREEN frog hoodie with protruding frog eyes at the top and green sneakers.
All figures HUMAN FACES. All four columns align exactly from top to bottom, regular center spacing, no touching, no overlapping, no cropping, no missing figures. Each character must have exactly four views (front, profile right, rear, front cheer). Transparent PNG.
```

## 庭院机关与三种水泡状态

[summer.webp](../assets/art/summer.webp)

```text
Use case: stylized-concept
Create a production quality transparent PNG SPRITE SHEET of exactly NINE in-game objects in perfectly regular 3 columns x 3 rows, square canvas. Use the poster for style ONLY, no humans. 2D Japanese party game, saturated happy, crisp smooth dark midnight navy linework, gorgeous bold cel shaded graphics with simple high contrast clean cheerful details, charming picture book proportions, juicy highlights. Each item centered in its own cell, taking 84% of its cell, generous clear transparent space separating every one, equal cell sizes. ABSOLUTELY TRANSPARENT background, no floor or cast shadows. No dividers, no text, no additional elements, no cropping. All game blocks are viewed from an elevated front THREE QUARTER TOP-DOWN platformer view, orthographic, centered front face and top face, NO side visible, no perspective tilt, NOT isometric. The footprint is square and the overall silhouette fits in a square. Highlights on top left.
Top row left to right: 1. a solid indestructible square block of pale periwinkle-grey BLUE STONE with soft beveled corners, one recessed flat polished pale icy-blue top slab and little steel hex bolts. 2. Classic warm tangerine honey wooden square shipping crate made of planks, chunky timber frame with four screws and a horizontal board. 3. A different square wooden crate with a big very distinct CROSSED X wooden boards in blonde yellow on darker wood on the TOP face.
Middle row: 1. Beautiful compact rounded dense leafy green hedge cube with a few pretty large white daisies and yellow centers. 2. Lush PINK cherry blossom bush cube with a few big pink blossoms and leafy base. 3. A small pile of broken wooden box shards and flying chips.
Bottom row: 1. One large adorable transparent round brilliant cyan blue water balloon sphere, TWO dark navy vertical oval eyes, tiny smiling mouth, little tied nozzle on top with a small golden band, white glossy reflections just like poster. 2. SAME brilliant blue water balloon but nervous expression with closed squinty eyes, with white highlight glints. 3. SAME water balloon flushed hot pink RED with worried squinty eyes, swelling about to burst, no fire.
All 9 objects similar scale and independent. Exactly these 9. Transparent background with clear gutters.
```

## 春日庭院

[shore.webp](../assets/art/shore.webp)

```text
Use case: stylized-concept
Top-down orthographic 2D GAME ARENA ENVIRONMENT PLATE, no words or UI. Use the poster as STYLE REFERENCE ONLY (no characters anywhere). 3:2 landscape. A beautiful, cheerful coastal Japanese outdoor miniature garden stadium surrounds an EMPTY rectangular lawn. Directly overhead slightly angled view, parallel lines, squared off vertically and horizontally, not isometric. Near symmetrical. High quality anime game graphic with clean inky blue-black outlines and vivid graphic cel shaded watercolor details, cute bright colors, sunlight from upper left, tropical turquoise water; no pixel art. The huge plain EMPTY bright yellow green grass rectangular field in the very center must occupy 72% of the width and 72% of the height. No objects, paths, bushes, trees, walls or decoration on that grassy rectangle. Perfect straight horizontal and vertical edges. No grid painted into the grass. Very small golden white flower petals blowing across grass, soft patches of grass, keep open interior very simple.
Scene ON THE BORDER ONLY, narrow frame around the whole grass field: continuous pale warm stone edging around the rectangle, then a vivid turquoise canal moat with little white wave crests and sunny caustics all around including bottom edge. Bright coral-red arched wooden bridge entering at the middle left over water, Japanese red and white lanterns, blue tile roof Japanese summer festival stalls with red and white striped awnings and small red and yellow pennants along the very top edge. Puffy coral-pink sakura trees and dense emerald greenery with flowers framing all four outside corners. A beach parasol or life ring at the right edge, little lily pads. Very top down with roofs seen from above but also the sides. Decorative details compact small scale limited to the outermost border areas, game readability. Sharp clean illustrations. No people or animals, no title, no materials or props inside the playing field, no border around entire image.
```

## 模式徽章与拾取道具

[badges.webp](../assets/art/badges.webp)

```text
Use case: stylized-concept
An EXACT 3 by 3 regular square sprite sheet of NINE isolated, extremely clear and bold video game icons. True transparent background, absolutely no text except "+1". Use uploaded summer game poster only for style. Large central graphic pictograms with thick smooth very dark indigo outlines, toy-like cel-shaded polished enamel, strong highlights, simple high contrast, readable when tiny. Pure front view, even 3 by 3 grid with generous transparent gaps around each sticker. All items must fit completely within their cell. ALL icons separate, no overlap. Top 3 icons for menu without backgrounds. Remaining 6 game pickups framed in bright rounded square badges with lemon-gold rims and midnight navy contours.
ROW 1: highly iconic bold graphics, NO background behind them. First: two stylized white and icy blue toy swords crossing at an X, with coral handles, little golden star glints, cartoon competitive play logo. Second: pair of cute overlapping simplified head & shoulder team/player silhouettes, one red and one blue, tiny dark dot eyes, both facing front, team icon. Third: a stylized folded pale yellow treasure map with green island and a big tilted red compass needle in a gold-rimmed compass on top, adventure icon.
ROW 2: All rounded square badges with thick golden frames, without words except first. First: big legible white "+1" on a vivid cyan blue background, small bubbles. Second: classic round navy black cartoon bomb with short lit curly fuse on a mint green background. Third: blue sneaker with white wing on red orange background.
ROW 3: First: blue shield with white cross on grey indigo background in square golden frame. Second: a silver sewing needle tilted at 45 degrees with big needle eye on a pink background, square golden frame. Third: one glossy coral red HEART with thick dark navy contour and white glint, no frame just a heart floating.
Clear gaps separating all items, 9 cute icons, all similar scale, perfectly aligned centers, simple shapes. No words or logos, no grid lines, no background.
```

## 八张地图的主题障碍

[objects-biomes.webp](../assets/art/objects-biomes.webp)

```text
Use case: style-transfer
This is a production game sprite sheet. The FIRST image is the target sheet of 16 obstacles; the SECOND image is the desired new cel shaded cartoon style (do NOT add any objects from the second sheet). Redraw all 16 objects of sheet 1 as chunky glossy, readable, cel shaded Japanese cartoon objects to match the crisp energetic flat illustrated linework of sheet 2. Smooth thick very dark midnight indigo outlines. Simplified chunky forms with near-solid shadows, bright pops of light from upper left. Minimal texture, not pixel art, vibrant, clean high quality. Same slightly top-down orthographic front angle, not tilted. True transparent background. 4 columns, 4 rows equal square cell layout, same exact order and subject as sheet 1. Each sprite fits inside 80 percent of its cell, generous clear transparent space separating every item in every direction. Clear gaps. No cast shadows or text.
Row ONE: chunky gray mooring post with iron ring on square stone base; brown timber barrel with rope coiled on top; square gray mossy stone fountain spouting blue water; mint herb bush with lavender blossoms.
Row TWO: red wooden post wrapped in festival sash; wicker basket with tangerines and limes; rounded aqua ocean rock with sea shells; cute coral pink and orange cluster.
Row THREE: chunky icy blue rock with white snow; little snow-covered pine tree; broken ancient pillar; orange clay urn with vines.
Row FOUR: wooden fruit press on very small table with one apple; rounded peach tree shrub with 3 bright peaches; dark navy volcanic rock with bright orange cracks; a wooden crate filled with glowing orange crystals.
IMPORTANT separate pieces. Preserve regular exact 4x4 layout, no overlapping or touching between sprites, all sprites equally spaced and same size. No cropped edges. No labels. Only these 16 sprites in exactly 4 rows and 4 columns, transparent gaps between every item.
```

## 深潮龙王的三种状态

[sea-dragon.webp](../assets/art/sea-dragon.webp)

```text
Use case: style-transfer
Refine this original game character sheet into crisp, detailed, glossy bright new Japanese 2D cartoon game artwork. The FIRST uploaded image is the exact dragon design and three horizontal cels to redraw. SECOND image is style reference for linework and posing ONLY, do not include those kids. Generate exactly THREE different poses of the same cute chibi tide dragon boss, three equally spaced full-body game sprites in a single horizontal row. Wide aspect ratio 3:1. TRUE transparent background. BOLD smooth saturated cel shading, clean dark midnight navy ink outlines, rich turquoise dorsal scales, soft pale butter-yellow belly, golden horns, large expressive golden eyes, stubby legs with ivory claws, round snout with two very small white fangs, small fin ears, curvy thick tail with teal tip. No wings. Slightly elevated 3/4 game view facing toward front-left, four feet planted. Keep compact square silhouette. First dragon ready for battle, confident cheeky smirk with bright blue-green eyes. Second very same character but a bit enraged, fiery yellow eyes, two small pink scuff marks on its shoulder. Third same character exhausted, a bit crouched, brows down and eyes narrowed and a little sweat drop, darkened turquoise scales and two orange red scuff marks on its shoulder. Keep all at same size with same baseline, simple readable poses; equal clear spaces between them, no touching or overlapping. No VFX beyond body, no shadows, no floor, no background, no swatches, no writing, no borders. No cropping. Not pixel art. Three sprites only.
```
