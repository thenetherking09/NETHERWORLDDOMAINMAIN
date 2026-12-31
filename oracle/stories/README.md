# Oracle Stories

Stories are stored as individual files in this directory structure:

```
oracle/stories/
  {member-id}/
    {story-id}/
      story.json          # metadata
      chapters/
        chapter-1.md      # chapter content
        chapter-2.md
      lore.json           # world-building entries
      timeline.json       # chronology
      elements.json       # characters, places
      relationships.json  # character connections
      visual-refs.json    # Gallery references
```

Each story has a unique ID and belongs to a member. Content is Markdown for readability, JSON for structure.
