# PriestPresent: Complete Specification

A custom-built presentation program for church media, designed from scratch. This document records every decision and detail discussed so far. **Nothing has been built yet** apart from a clickable design preview of the interface. The build starts only when the owner says so.

---

## 1. Project summary

| Item | Decision |
|---|---|
| **Name** | PriestPresent |
| **First version** | Browser-based |
| **Colors** | The analogous palette (deep blue through magenta), kept as designed |
| **Screens** | One screen only: projecting to a single screen |
| **Operators** | One person operating it |
| **Quality goal** | "The best", with control over every inch of the screen |
| **Build status** | Not started. Wait for the go-ahead |

### What this means for scope

Because there is one operator and one screen, these features from earlier discussion are **deferred to a later version**:

- Phone and tablet remote control, and operator roles
- Stage display for the band and pastor
- Separate layouts for lobby, stream, and stage outputs
- Multiple saved control-screen layouts per operator or role
- Live-stream integration through OBS (still possible later, since the output page is a normal web page)

They are listed in this document so nothing is lost, and each is marked **(later)**.

---

## 2. Background: how the idea developed

### 2.1 Existing software considered

| Software | Notes |
|---|---|
| **ProPresenter** (Renewed Vision) | Industry standard. Lyrics, scripture, video, live-stream integration. Paid. Mac and Windows. Most customizable, but needs more training and one or two dedicated operators |
| **EasyWorship** | Windows-based, easy for volunteers. Good for small to mid-size churches |
| **Proclaim** (Faithlife) | Cloud-based, subscription, good for teams. Next best choice if simplicity matters more than control |
| **OpenLP** | Free and open source, solid lyrics and scripture support |
| **MediaShout** | Similar to ProPresenter, with church-specific libraries |
| **PowerPoint or Google Slides** | Free or already owned, but clunky for lyrics, live video, and quick changes |

### 2.2 What ProPresenter offers (the benchmark to beat)

- **Layers and looks:** backgrounds, props, masks, and messages stack independently
- **Multi-screen output:** sanctuary, stage display, lobby, live stream, confidence monitors, each with different content
- **Triggers and macros:** cue lights, audio, video, and lighting changes from one click
- **Remote control:** phone and tablet apps
- **Integrations:** Planning Center, NDI, Blackmagic, lighting and audio consoles through MIDI and DMX
- **Stage display:** custom layouts with timers, next-slide previews, and messages

### 2.3 Decision to build instead

The owner wants to create their own, with every element controllable by anyone who needs to. Building on web technology (HTML, CSS, canvas) allows control of every pixel, which is where a custom build can beat ProPresenter.

---

## 3. Architecture

### 3.1 Parts

| Part | Purpose |
|---|---|
| **Control view** | Where the operator builds the service, manages songs and scripture, previews, and sends slides live |
| **Output view** | A clean fullscreen page for the projector |
| **Sync** | The two views stay in step. In the browser version this can run through the browser itself between two windows. A small WebSocket server is needed later for remotes and other devices **(later)** |
| **Local storage** | Songs, templates, layouts, settings, and Bible translations kept on the computer |

### 3.2 How a slide goes live

1. The operator selects a slide and it appears in **Preview** (blue, "NEXT").
2. The operator presses **Go live**.
3. The output window shows the slide, using the chosen template and transition.

### 3.3 Technology

- HTML, CSS, JavaScript, with canvas for masks and effects
- WebSockets for sync between devices **(later)**
- OBS can capture the output page as a browser source for streaming **(later)**
- Electron packaging to make a desktop app **(later)**

### 3.4 Offline behavior

Scripture, songs, templates, and fonts must work with no internet, so a Wi-Fi drop never interrupts a service. Fonts are bundled, and Bible translations are stored locally.

---

## 4. Build order (as originally proposed)

1. Slides with text, backgrounds, and video
2. Song library with auto-split lyrics
3. Scripture lookup (Bible)
4. Service playlist
5. Layers (lower thirds, announcements, clear buttons)
6. Stage display with timers and messages **(later)**
7. Remote control for phones **(later)**
8. Packaging as a desktop app with Electron **(later)**

### Agreed first version (what the browser build starts with)

- Control screen and output screen
- Slides, backgrounds, and text masking
- Offline KJV and WEB Bibles built in
- Songs, service order, clear buttons
- Text controls (section 8)
- A layout designer for moving things around (section 9)

---

## 5. Features

### 5.1 Slides

- Text, images, looping video, and animated backgrounds
- Backgrounds set per slide, per song, or as a default for the whole service
- Blur, dim, and color-overlay sliders so text stays readable on busy video
- Transitions: fade, slide, and zoom, with adjustable timing

### 5.2 Song library

- Add, edit, search, and tag songs
- Paste lyrics and the app **auto-splits** them into slides
- Set the order of sections (for example verse, chorus, verse, chorus, bridge)
- Import and export so the library can be backed up
- Chords and notes visible on the stage display only **(later)**

### 5.3 Scripture

- Type a reference such as "John 3:16" and jump straight to the verse
- Show **two translations side by side**
- Long passages **split automatically across slides**
- Reference line styled separately from the verse

**Bible sources**

- **Downloaded, offline Bible (recommended):** pick a translation, the app downloads it once and stores it locally. Free public-domain options: **KJV, WEB, ASV**. A good source is the open-source **scrollmapper bible_databases** project on GitHub.
- **API key option:** paste a free key from **API.Bible** (American Bible Society), which offers many translations, or the **ESV API**. Verses already fetched are cached.
- **Setup screen:** the user downloads the Bible data and configures everything there. It handles either approach, and translations can be added or removed.
- **Starting point:** KJV and WEB built in offline, with the API key option added after.
- **Licensing:** NIV, NKJV, NLT, and similar translations cannot be bundled. The church would need to use them through an API with its own license, or import files it has legally obtained.

### 5.4 Service playlist

- Build the service order from songs, scripture, announcements, videos, and blank slides
- Drag to reorder and duplicate items
- Save as a reusable template
- Step through with Next and Previous, or jump to any item
- Import from Planning Center **(later)**

### 5.5 Layers and clearing

Separate layers, each controllable alone:

1. Background
2. Slide text and media
3. Lower thirds
4. Announcements and messages
5. Overlays such as logos and clocks

**Clear buttons**, each one tap, each leaving the other layers running:

- Clear text
- Clear background
- Clear media
- Clear all

---

## 6. Backgrounds and screen design

### 6.1 Backgrounds

- Images, looping video, solid colors, gradients, and animated motion backgrounds
- Per-slide, per-song, or per-service defaults
- Blur, dim, and color-overlay sliders to keep text readable

### 6.2 Screen layout editor

- Drag-and-drop template designer
- Position, resize, and rotate text boxes
- Safe-area guides
- Fonts (including uploaded fonts), size, color, shadow, outline, spacing, and alignment
- Separate templates for **lyrics, scripture, announcements, and lower thirds**
- Different layouts per output: sanctuary, stage, lobby, stream **(later: only the sanctuary output is needed for now)**

### 6.3 Live control

- Clear text, clear background, and clear everything with separate buttons
- Fade, slide, and zoom transitions with adjustable timing

---

## 7. Masking words

The owner asked for **both** kinds of masking.

### 7.1 Text filled with video or images

- Uses CSS `background-clip: text` or a canvas mask, so a video or image plays through the letters
- Works with animated backgrounds, so lyrics can shimmer with moving water or clouds
- Adjustable per template: fill source, outline, shadow, and glow
- Visual masks also include vignette edges, and feathering or cropping regions of the screen
- **Limit:** video-filled text looks best with bold, thick fonts, so the designer includes a preview to help choose a font

### 7.2 Hiding and revealing words

- Reveal by **line**, **word**, or **letter**, with timing you set
- **Click-to-advance** reveal for sermon points, so the audience sees only what has been reached
- Reveal using a wipe, a fade, or a soft gradient mask sweeping across the text
- A **Blank text** button that keeps the background running

### 7.3 Combined

A scripture verse can fill with a slow video of clouds and reveal word by word as the pastor reads.

---

## 8. Text controls

*Note: the last message on this topic ended mid-sentence ("Font size and fonts of texts and more to the text and"). The list below covers everything reasonably implied. Anything else wanted can be added.*

### 8.1 Font and size

- A font list, plus uploading your own font files
- Size by slider or exact number
- **Auto-fit** option that shrinks long text to fit the slide
- Weight from light to extra bold, and italic
- Separate sizes for lyrics, scripture, and the reference line

### 8.2 Spacing and shape

- Line height, letter spacing, and paragraph gaps
- Alignment: left, center, right, or justified
- Case: as typed, uppercase, or lowercase
- Text box width and margins, with a safe-area guide

### 8.3 Look

- Color, including the palette's cream and gold, and opacity
- Gradient fills
- Shadow, outline, and glow with adjustable softness
- A background strip behind the text, with blur, so text stays readable over video
- The video or image fill and reveal effects from section 7

### 8.4 Control while live

- **A / A+ buttons** to bump the size down or up instantly
- Changes can apply to **one slide, the whole song, or every slide of that type**

### 8.5 Bundled fonts

Free, church-friendly fonts that work offline: **Montserrat, Lato, Open Sans, Playfair Display, and Bebas Neue**. Bold, thick fonts suit video-filled text.

---

## 9. Layout designer and rearranging

The owner wants the layouts to be rearrangeable.

### 9.1 Slide layouts

- Drag text boxes, reference lines, logos, and clocks anywhere on the slide
- Resize and rotate with handles
- Snap guides and safe-area outlines
- Save the result as a **named template** (for example "Lyrics, bottom third") and apply it to any slide or song

### 9.2 Control screen layout

- The panels (preview, live, service order, scripture, media) can be dragged, resized, and docked
- Hide the panels the operator doesn't need
- **Reset to default** always one tap
- Saved layouts per operator or role, such as "Slides operator", "Sound booth", and "Pastor's tablet" **(later: only one operator now)**

### 9.3 Limit

Dragging and resizing with a finger on a phone is fiddly, so the designer works best on a laptop or tablet.

---

## 10. Interface design

### 10.1 Design approach

- A **dark theme** for the control screen, since operators work in dim sanctuaries and bright screens are distracting
- An **analogous palette**: colors side by side on the color wheel, from deep blue through indigo and violet to magenta, for a cohesive modern look with a distinct color per state
- Surfaces use subtle gradients and soft glows in the same hue family so panels feel layered, not flat

### 10.2 Palette

**Surfaces (darkest to lightest)**

| Role | Hex |
|---|---|
| Background | `#0F1020` |
| Panels | `#181A32` |
| Raised cards and hover | `#22254A` |
| Borders | `#2F3363` |

**Accents (one family)**

| Role | Hex |
|---|---|
| Preview and next | `#5B8CFF` (blue) |
| Selected | `#7C6CFF` (indigo) |
| Highlights and buttons | `#A76BFF` (violet) |
| **Live** | `#E154C7` (magenta, the warmest end, so it stands out) |

**Text**

| Role | Hex |
|---|---|
| Main | `#EEF0FF` |
| Muted | `#9A9DC8` |

### 10.3 Rules for state

- **Live:** glowing border, pulsing dot, and a "LIVE" label
- **Next/Preview:** blue border and a "NEXT" label
- Operators never rely on color alone

### 10.4 Default slide looks (what the congregation sees)

- **Lyrics:** white text with a soft shadow over a dimmed deep navy or dark teal background
- **Scripture:** cream text `#F6EFE0` over a slow dark video, with the reference in gold
- **Announcements:** a lighter, warmer palette with clear contrast
- All text keeps strong contrast, even over busy video

### 10.5 Themes

- Everything is a **theme that can be changed**: pick the accent color, and each template gets its own colors
- Presets: **Classic, Modern, Light**
- For now the analogous palette stays as the default. Church brand colors can be added later

### 10.6 Earlier palette (replaced)

The first proposal was charcoal `#14161A`, panels `#1E2127`, gold accent `#D9A441`, live red `#E5484D`, preview blue `#4C8DFF`, text `#ECEEF2`. The owner asked for colors that are close to each other, so it was replaced by the analogous palette above.

### 10.7 Design preview (already built)

A clickable mockup exists at https://claude.ai/artifact/XUtSVVJMTFFvfu4Rqc3Mh8. It shows:

- Preview (blue, NEXT) and Output (magenta, glowing, LIVE) side by side
- A service order list: tap a slide, then press Go live
- Clear text, Clear background, and Clear all buttons
- An animated stand-in for video-filled text
- Word-by-word reveal
- Palette swatches with hex codes

It is only a visual mockup: backgrounds are gradients rather than real video, and there is no Bible lookup yet.

---

## 11. Phases

| Phase | What is built |
|---|---|
| **1. Browser version (starting now, when approved)** | Control and output screens, slides, backgrounds, text masking, reveals, text controls, offline KJV and WEB |
| **2. Songs and playlist** | Song library with auto-split lyrics, service order, clear buttons and layers |
| **3. Layout designer** | Draggable, resizable text boxes, saved templates, rearrangeable control panels |
| **4. Scripture expansion** | Translation manager, API key option, side-by-side translations |
| **5. Later extras** | Stage display, phone remotes with roles, per-output layouts, OBS streaming notes, Planning Center import |
| **6. Packaging** | Local server and Electron desktop app, installer, backups |

---

## 12. What can be delivered from this chat

- **Browser version:** a working web app that runs on one computer, with a second window for the projector. This matches the single-screen, single-operator setup.
- **Server and desktop parts (later):** code for the sync server, Bible downloads that need a server, phone remotes, and the Electron package can be written, but they run on your own computer and need testing on the church's equipment.
- **Important:** pressing "download Bible" inside a pure browser page depends on what the browser allows. Some Bible sources can only be fetched through a small helper program, so the first version may ship with KJV and WEB included, and the download option comes with the desktop step.

---

## 13. Limits and risks

- **Bible licensing:** only public-domain translations can be bundled. Others need a licensed API or legally obtained files.
- **Music licensing:** showing lyrics in church needs a license such as CCLI. The app doesn't provide lyrics or licenses.
- **Video performance:** video-filled text needs a reasonably capable computer. Test on the real hardware.
- **Touch editing:** layout editing is best on a laptop or tablet.
- **Reliability:** for live services keep a backup plan (such as an exported slide deck) until the app has proven itself over several services.
- **Training:** a custom tool with this much control still needs a short learning period for the operator.

---

## 14. Open questions

1. Is a CCLI license in place for lyrics?
2. Which Bible translations does the church want first, beyond KJV and WEB?
3. What was meant at the end of the last text-controls message ("...and more to the text and")?
4. Which computer and operating system will run it, and what resolution is the projector?
5. Are there church logos or brand colors to add later?
6. Is a desktop installer wanted soon after the browser version, or is the browser version enough for now?

---

## 15. Status

- Decisions recorded: name, browser-first, palette, one screen, one operator
- Instruction from the owner: **do not build anything yet**
- Next step: owner says when to start building the browser version (phase 1)
