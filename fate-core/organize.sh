#!/usr/bin/env bash
set -euo pipefail

# Helper function to create directory and move file if it exists
move_file() {
  local src="$1"
  local dest_dir="$2"
  mkdir -p "$dest_dir"
  if [[ -f "$src" ]]; then
    mv "$src" "$dest_dir/"
  else
    echo "Warning: $src not found, skipping."
  fi
}

# Basics
move_file "basics.md" "Basics"
move_file "what-you-need-play.md" "Basics"
move_file "players-gamemasters.md" "Basics"
move_file "character-sheet.md" "Basics"
move_file "taking-action-dice-ladder.md" "Basics"
move_file "fate-points.md" "Basics"
move_file "start-playing.md" "Basics"

# Game Creation
move_file "game-creation.md" "Game Creation"
move_file "setting-your-game.md" "Game Creation"
move_file "making-setting-work-fate.md" "Game Creation"
move_file "games-scale.md" "Game Creation"
move_file "settings-big-issues.md" "Game Creation"
move_file "faces-places.md" "Game Creation"
move_file "make-characters.md" "Game Creation"

# Character Creation
move_file "character-creation.md" "Character Creation"
move_file "your-character-idea.md" "Character Creation"
move_file "phase-trio.md" "Character Creation"
move_file "skills.md" "Character Creation"
move_file "stunts-refresh.md" "Character Creation"
move_file "stress-consequences.md" "Character Creation"
move_file "youre-all-set.md" "Character Creation"
move_file "quick-character-creation.md" "Character Creation"

# Aspects & Fate Points
move_file "aspects-fate-points.md" "Aspects & Fate Points"
move_file "types-aspects.md" "Aspects & Fate Points"
move_file "what-aspects-do.md" "Aspects & Fate Points"
move_file "making-good-aspect.md" "Aspects & Fate Points"
move_file "invoking-compelling-aspects.md" "Aspects & Fate Points"
move_file "using-aspects-roleplaying.md" "Aspects & Fate Points"
move_file "fate-point-economy.md" "Aspects & Fate Points"

# Skills & Stunts
move_file "skills-stunts.md" "Skills & Stunts"
move_file "building-stunts.md" "Skills & Stunts"
move_file "default-skill-list.md" "Skills & Stunts"
move_file "athletics.md" "Skills & Stunts"
move_file "burglary.md" "Skills & Stunts"
move_file "contacts.md" "Skills & Stunts"
move_file "crafts.md" "Skills & Stunts"
move_file "deceive.md" "Skills & Stunts"
move_file "drive.md" "Skills & Stunts"
move_file "empathy.md" "Skills & Stunts"
move_file "fight.md" "Skills & Stunts"
move_file "investigate.md" "Skills & Stunts"
move_file "lore.md" "Skills & Stunts"
move_file "notice.md" "Skills & Stunts"
move_file "physique.md" "Skills & Stunts"
move_file "provoke.md" "Skills & Stunts"
move_file "rapport.md" "Skills & Stunts"
move_file "resources.md" "Skills & Stunts"
move_file "shoot.md" "Skills & Stunts"
move_file "stealth.md" "Skills & Stunts"
move_file "will.md" "Skills & Stunts"

# Actions & Outcomes
move_file "actions-outcomes.md" "Actions & Outcomes"
move_file "four-outcomes.md" "Actions & Outcomes"
move_file "four-actions.md" "Actions & Outcomes"

# Challenges, Contests, & Conflicts
move_file "challenges-contests-conflicts.md" "Challenges, Contests, & Conflicts"
move_file "challenges.md" "Challenges, Contests, & Conflicts"
move_file "contests.md" "Challenges, Contests, & Conflicts"
move_file "teamwork.md" "Challenges, Contests, & Conflicts"

# Challenges, Contests, & Conflicts / Conflicts (nested chapter)
move_file "conflicts.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "setting-scene.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "establishing-sides.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "turn-order.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "exchange.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "resolving-attacks.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "conceding-conflict.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "getting-taken-out.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "movement.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "advantages-conflict.md" "Challenges, Contests, & Conflicts/Conflicts"
move_file "ending-conflict.md" "Challenges, Contests, & Conflicts/Conflicts"

# Running the Game
move_file "running-game.md" "Running the Game"
move_file "what-do-during-game-creation.md" "Running the Game"
move_file "what-do-during-play.md" "Running the Game"
move_file "creating-and-playing-opposition.md" "Running the Game"

# Scenes, Sessions, & Scenarios
move_file "scenes-sessions-scenarios.md" "Scenes, Sessions, & Scenarios"
move_file "defining-scenarios.md" "Scenes, Sessions, & Scenarios"
move_file "find-problems.md" "Scenes, Sessions, & Scenarios"
move_file "ask-story-questions.md" "Scenes, Sessions, & Scenarios"
move_file "establish-opposition.md" "Scenes, Sessions, & Scenarios"
move_file "set-first-scene.md" "Scenes, Sessions, & Scenarios"
move_file "defining-scenes.md" "Scenes, Sessions, & Scenarios"
move_file "scenario-play.md" "Scenes, Sessions, & Scenarios"

# The Long Game
move_file "long-game.md" "The Long Game"
move_file "building-arc.md" "The Long Game"
move_file "building-campaign.md" "The Long Game"
move_file "advancement-change.md" "The Long Game"
move_file "world-advancement.md" "The Long Game"

# Extras
move_file "extras.md" "Extras"
move_file "creating-extra.md" "Extras"
move_file "more-examples-extras.md" "Extras"

# Standalone chapters
move_file "feedback-heroes.md" "Feedback Heroes"
move_file "veterans-guide.md" "Veteran's Guide"

echo "Done! All files organized into folders."
