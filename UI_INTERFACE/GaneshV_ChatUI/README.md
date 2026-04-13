# CampusPe Chat UI Assignment - Ganesh V

This project is a modern, responsive chat user interface built strictly with HTML, CSS, JavaScript, jQuery, and Bootstrap 5 as required by the CampusPe Gen AI Assignment. It features a highly aesthetic "glassmorphism" design, exceeding the visual quality of standard chat interfaces while implementing all required features and several bonuses.

## Features Completed
- **HTML Structure**: Semantic tags, Bootstrap 5 integration, FontAwesome icons.
- **CSS Styling**: Custom variables, responsive grid/flex layouts, modern gradients, glass panels, and hover/focus states.
- **JavaScript/jQuery Logic**: Adding dynamic messages, smart auto-scrolling, state management for buttons.
- **Responsiveness**: Fully responsive mobile-first approach with a slide-out hamburger menu on smaller screens.
- **Aesthetics**: Premium color choices, customized tooltips, animated glows.

### Bonus Features Implemented
- **Dark/Light Mode Toggle**: Located in the sidebar at the bottom next to the user profile. Seamlessly transitions variables without reloading.
- **Typing Animation (Letters)**: Custom JavaScript typewriter effect string parser that writes the mock AI response character by character.
- **Custom Scrollbar**: Specially styled webkit scrollbar for a seamless integrated feel.

## Structure
```
GaneshV_ChatUI/
│
├── index.html          # Main HTML entry point
├── css/
│   └── style.css       # All styles and animations
├── js/
│   └── chat.js         # Interactivity and behavior
├── screenshots/        # Directory ready for screenshots
└── README.md           # Documentation
```

## How to Run
1. Unzip the folder.
2. Open `index.html` in any modern web browser (Google Chrome, Firefox, Edge, Safari).
3. No server or backend is required! Everything works directly in the browser via file protocol (`file:///`).

## Notes on Usage
- The "New Chat" button correctly clears the screen and resets the state.
- Hitting `Enter` will send a message. `Shift` + `Enter` creates a newline.
- You can click any of the suggestion cards on the welcome screen to auto-fill the input area.
