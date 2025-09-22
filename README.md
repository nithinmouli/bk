# Database Schema - Table Relations

## 📊 Table Structure Diagram

```
┌─────────────────────────────┐
│            User             │
├─────────────────────────────┤
│ id (PK)        String       │
│ gmail          String       │
│ password       String       │
│ Name           String?      │
│ createdAt      DateTime     │
│ updatedAt      DateTime     │
└─────────────────────────────┘
                │
                │ 1:M (authorId)
                ▼
┌─────────────────────────────┐
│           Posts             │
├─────────────────────────────┤
│ id (PK)        String       │
│ title          String       │
│ description    String       │
│ authorId (FK)  String       │ ──┐
│ createdAt      DateTime     │   │
│ updatedAt      DateTime     │   │
└─────────────────────────────┘   │
                │                 │
                │ 1:M             │
                ▼                 │
┌─────────────────────────────┐   │
│          comments           │   │
├─────────────────────────────┤   │
│ id (PK)        String       │   │
│ content        String       │   │
│ postId (FK)    String       │ ──┘
│ authorId (FK)  String       │ ──┐
│ createdAt      DateTime     │   │
│ updatedAt      DateTime     │   │
└─────────────────────────────┘   │
                                  │
                                  │
┌─────────────────────────────┐   │
│            like             │   │
├─────────────────────────────┤   │
│ id (PK)        String       │   │
│ postId (FK)    String       │ ──┘
│ userId (FK)    String       │ ──┐
│ createdAt      DateTime     │   │
│ UNIQUE(postId, userId)      │   │
└─────────────────────────────┘   │
                ▲                 │
                │ 1:M             │
                └─────────────────┘
```

## 🔗 Relationship Details

### Foreign Key Relationships:

```
User.id ──────────┬─── Posts.authorId     (1:M)
                  ├─── comments.authorId  (1:M)  
                  └─── like.userId        (1:M)

Posts.id ─────────┬─── comments.postId    (1:M)
                  └─── like.postId        (1:M)
```

### Constraints:

```
UNIQUE Constraints:
├─ User.gmail (unique email)
└─ like(postId, userId) (one like per user per post)

CASCADE DELETE:
├─ Delete User → Delete all their posts, comments, likes
├─ Delete Post → Delete all comments and likes on that post
└─ Delete Comment → No cascade (leaf node)
```

## 📋 Table Descriptions

| Table | Purpose | Key Relations |
|-------|---------|---------------|
| **User** | Store user accounts | Has many posts, comments, likes |
| **Posts** | Store blog posts | Belongs to User, has many comments/likes |
| **comments** | Store post comments | Belongs to User and Posts |
| **like** | Store post likes | Belongs to User and Posts (unique pair) |

## 🎯 Data Flow Examples

### Creating a Post:
```
User (id: "user123") 
    └── Creates Posts (authorId: "user123")
```

### Adding Comments:
```
Posts (id: "post456")
    ├── Comment 1 (postId: "post456", authorId: "user123")
    ├── Comment 2 (postId: "post456", authorId: "user789")
    └── Comment 3 (postId: "post456", authorId: "user123")
```

### Liking Posts:
```
Posts (id: "post456")
    ├── Like 1 (postId: "post456", userId: "user123")
    ├── Like 2 (postId: "post456", userId: "user789")
    └── Like 3 (postId: "post456", userId: "user101")
    
Note: user123 cannot like post456 twice due to UNIQUE constraint
```
