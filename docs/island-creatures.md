# 海岛怪物与首领

使用内置 ImageGen，分别参考游戏原有的五张图集重新绘制。原画为透明 PNG，使用 FFmpeg 的 libwebp 编码器以质量 92 和压缩等级 6 保存，保留原始分辨率与透明通道。游戏按每帧的可见边界定位脚底，帧坐标见 [actors-art.js](../actors-art.js)。

- 普通小怪最长边为 54 个游戏单位，保留空中悬浮和破甲动作。
- 地图首领最长边为 88，疲惫时趴下。花盆寄居蟹有正面、侧面、背面、翻倒四帧。
- 深潮龙王的三帧共用基线。受伤后双眼变色，生命只剩三格时压低头部并露出汗珠。

## 通用提示词

每张图集使用下列通用段落，后接相应的单张提示词。

```text
Use case: style-transfer
Use the supplied atlas only for the order and identity of these original game mascots. COMPLETELY REDRAW it as modern high-definition print-clean Japanese party game cel illustration for a breezy summer island world. Dramatic clarity at just 50 pixels tall: compact, plump and rounded toy-like silhouettes, short oversized paws, large expressive faces, tiny focused eyes with a pinpoint white gleam, buoyant body language. Deliberately few shapes and generous empty space, only three or four harmonious colors per mascot. Sky blue, warm milk white, mint, amber and berry accents. Sturdy clean deep blue-grey #15365B contour about 2 percent creature height, finer lines inside, immaculate single cel shadows on lower right and a small white curve highlight from top left, mostly even flat color. Soft cheerful designer toy character charm, never realistic 3D. No black lines, no texture, no gradient shading, no painterly detail, no pixel art. Consistent three-quarter elevated game view.
Production sprite atlas on TRUE TRANSPARENT BACKGROUND. No frames, no white borders or stickers, no floor or cast shadows, no text or numbers, NO labels, no separators, no grid lines, no stray marks. Every sprite is completely visible including appendages with clear space all around it. Place each precisely centered in its own equal cell. Each design should fill about 80% of the width and height of its cell, leaving generous transparent padding, absolutely no touching or overlaps.
```

## 九张地图的小怪

[biome-creatures.webp](../assets/art/biome-creatures.webp) · 1254 × 1254 · [参考图](classic-art/biome-creatures.png)

```text
Perfect square canvas EXACTLY NINE DIFFERENT individual mini mascots, aligned in a regular THREE BY THREE grid. Their noses face slightly right, except snail and lizard look left.
TOP ROW: 1. coral-pink plump bunny with two swept-back ears, milk white belly, ONE large pink cherry flower at ear. 2. coral orange crab with two claws and a navy blue sailor shell with a simple gold anchor. 3. mint snail with spring fresh leaf antennae and spiral shell, a small daisy on top.
MIDDLE ROW: 4. lively masked cinnamon tanuki wearing a glowing orange lantern on top of its head, red scarf, striped tail. 5. cheerful jellyfish with turquoise cap and a little branching red coral crown, three wavy lavender tentacles. 6. fluffy white snow owl with icy sky blue eyebrows, small golden beak.
BOTTOM ROW: 7. stout silver-grey stone golem with two amber eyes, bright green moss cap and a single sprout, strong squared paws. 8. warm brown chubby hedgehog clutching a single pink peach, one mint leaf on its head. 9. indigo baby lizard, bright orange furnace scales and a curled flame tail, gold eyes.
```

## 八位地图首领

[biome-bosses.webp](../assets/art/biome-bosses.webp) · 1254 × 1254 · [参考图](classic-art/biome-bosses.png)

```text
Perfect SQUARE canvas. Recreate EIGHT UNIQUE ORIGINAL GUARDIANS, each TWICE, normal and tired, in a regular FOUR COLUMN BY FOUR ROW atlas, 16 separate sprites ordered like the input image. Strong stance and slightly determined confident expressions, three quarters facing towards LEFT. Separate characters; no shared space. Important: the bottom half displays the SAME 8 characters appearing winded after attack with their eyes closed and slouched low, lower visual center than the originals.
ROW ONE: 1. tan deer with white belly and pink cherry blossom antlers. 2. brown sea otter holding navy anchor with gold band. 3. leaf green frog wearing white lily flower cap. 4. tanuki in blue coat with red festival drum on belly and drumsticks.
ROW TWO: 1. white wool goat with sky blue horns. 2. slate rock turtle with bright mint spiral on its shell. 3. round reddish baby boar with tiny tusks and pink peach with green leaf on head. 4. indigo salamander with bright orange belly and simple flame fin.
ROW THREE: EXACT same four from row ONE slouching with eyes closed, same colors and props, exhausted after their charge, facing left, lying low or sitting. Deer rests, otter slumps, frog rests, drum tanuki exhausted.
ROW FOUR: EXACT same four from row TWO slouching with eyes closed, same colors and props, exhausted after their charge, facing left, lying low. Goat rests, turtle rests, boar rests, salamander rests.
Critical four rows of four. No two frames may touch, preserve all 16 designs. Every sprite must still be recognizable as itself from its colors and silhouette.
```

## 花盆寄居蟹

[hermit.webp](../assets/art/hermit.webp) · 2172 × 724 · [参考图](classic-art/hermit.png)

```text
Exactly four separate poses in a single row of FOUR, on a wide panoramic canvas. Reimagine this original flowerpot hermit crab as an endearing miniature guardian. Rich coral orange claws, pale golden belly, cute big inquisitive eyes on stalks with a determined expression, carrying a terracotta plant pot with a blue and ivory wave stripe upside down on its back, a little pink five-petal flower with two mint leaves sprouting on top. Consistent proportions, same exact body scale, ONE character in four separate drawings.
Left to right, align their feet: 1. Facing the viewer, two rounded open claws. 2. Facing right in a side view, claws reaching to the right. 3. Back facing away from the viewer, terracotta pot seen from behind, no face. 4. Upside down, on its back, belly facing up, dazed spiral eyes and claws in the air. No flying pieces, no effects, no text. Please leave even padding between frames. Wide 3:1 panorama, all four sprites in full view.
```

## 旧进度里的种子精灵和火甲虫

[monsters.webp](../assets/art/monsters.webp) · 1774 × 887 · [参考图](classic-art/monsters.png)

```text
Wide 2:1 canvas. Two rows of four individual full-body sprites each in a perfectly even 4 columns x 2 rows sprite sheet.
Top row ALL FOUR are the exact same cute forest spirit: a cinnamon colored round seed character with bright green sprouting leaves, lilac stem and two little stubby feet. Naughty dark expressive oval eyes and angry eyebrows. 1. Facing forward, 2. moving towards the RIGHT in profile, 3. Back view with no eyes, 4. Facing forward, one foot lifted.
Bottom row ALL FOUR are the exact same cute volcanic bug: a little round dark indigo beetle with orange lava shell, two little upward pointing flame horns, yellow eyes and tiny cartoon feet, no wings. 1. Facing forward, 2. moving towards the RIGHT in profile, 3. Back view with no eyes, 4. Facing forward, one foot lifted.
Consistent proportions. Clear simple toy designs with minimal details, no floating pieces or shadows.
```

## 深潮龙王

[sea-dragon.webp](../assets/art/sea-dragon.webp) · 2172 × 724 · [参考图](classic-art/sea-dragon.webp)

```text
Wide 3:1 panoramic transparent canvas. Reimagine this row of three sprites as an adorable, memorable original ocean king. His compact powerful body is azure turquoise, two yellow horn fins like ocean waves on his head, cream belly, mint fins on sides of his cheeks, three ivory toenails on each paw, a big tail curling into an ocean wave. Tiny gold crown-like forehead marking. A cheeky, prideful rival, not a scary dinosaur.
Exactly ONE HORIZONTAL ROW, THREE equally-sized individual full-body poses of the SAME ocean king facing left, same position and same four feet in all three, matching design, clearly separated by 12% transparent padding. Express his declining health through these poses:
1. Ready for battle with confident blue eyes, tiny tooth under smirk.
2. Same dragon but angry with amber eyes, two small bright pink slash marks as a graphic symbol on its right shoulder.
3. The same dragon, low health, tired and annoyed with amber eyes, same two shoulder scratches now coral, head a little lower, big blue sweat drop over an eye. Keep his tail consistent. Do NOT replace his full body with only a head. No decorative water or scattered bubbles, no UI, no bars, no shadows. All three have exactly the same ground level.
```
