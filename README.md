# Chibi Ye Shanguang
inspired from some insta reels, A fun little hobby project made with help of AI that can play music and display gifs on your screen while also having simple and minimal UI and shortcuts
<br>
<img width="240" height="240" alt="Video Project 18" src="https://github.com/user-attachments/assets/9abcbb8f-c19a-48af-b977-b2e04fe42066" />

# Features
* Transparent .gif files in size of 150px X 150px window with small UI 
* UI opens on double-click window and contains :

  |Feaature | Description|
  |----|----|
  | Drag | to move the Window anywhere |
  | Hide | to Hide app in system tray |
  | Exit | to completly exit the Application |
  | Mute | to stop the music. |
  | play | to play any random song out of the target folder |
  | Auto | to autoplay any random song out of target folder (Toggle) |
  | Loop | to loop for the current song (Toggle) |
  | `<` Music `>` | Music slider to sequentially move through the target folder for music |
  | `<` Girl `>`  | Gif Slider to sequentially move through the target folder for gif files |

* Apart form UI App also has Shortcut keys:
  | Key/Combination | Usage |
  |----|----|
  |`A + Left/Right Arrow key` | works same as Audio Slider |
  |`G + Left/Right Arrow key` | works same as Gif Slider |
  |`K` | Works same as Play |
  |`L` | Toggles Loop |
  |`A + L` | Toggles autoplay |

* can act as standalone gif player with customizability to add your own gif and music files 
  everything lives in /asset folder both gifs and music files you can add here to let them appear here.
  ```
  %APPDATA% -> Chibi-Ye-Shanguang/assets
  ```
  After adding please `restart` the app.

# Assets

I don't own these assets and i found them on internet original creators are not mentioned for now but are credited as I'm just using them to describe my Application's original intended usage.

# AI Usage

Since Electron and NodeJS is quite new to me and even if i try and understand it there always exists a better way to do the same thing i can put a week on, so i chose to do the basic styling and design part
especially designing and implementing the UI and even the original JS Scripts before everything became complicated, while Claude do the heavylifting for feature implementation. especially things i don't understand about electron and NodeJS. 

there can be bugs but as of now i haven't faced any.

also of NodeIntegeration is set to true in main.js but it's not something to worry given that it's going to be an offline app also just for fun. 
