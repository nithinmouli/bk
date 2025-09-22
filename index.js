require('dotenv').config()
const express = require("express")
const app = express()
const port = 3000
const jwt = require("jsonwebtoken")
const bcrypt = require("bcrypt");
const jwtsecret = process.env.JWT_SECRET
const { PrismaClient } = require('./generated/prisma')
const prisma = new PrismaClient()
const authenticateToken = require('./middleware/auth')
app.use(express.json())

// Public routes (no authentication required)



app.post("/signup", async (req,res)=>{
    const {gmail,password} = req.body
    try{
        const existuser  = await prisma.user.findUnique(
            {
                where: {gmail}
            }
        )
        if(existuser)
            return res.json({msg: "the user already exist"})
        const hashpass = await bcrypt.hash(password,10)
        const user = await prisma.user.create({
            data : {
                gmail : gmail,
                password : hashpass
            }
        })
        const token = jwt.sign({userid : user.id}, jwtsecret)
        return res.json({
            msg : "user created successfully",
            token : token
        })
    }
    catch (err) {
        return res.json({
            msg : "error",
            error: err
        })
    }

})
//login
app.post("/login", async (req,res)=>{
    const {gmail,password} = req.body
    try {
        const user = await prisma.user.findUnique({
            where : {gmail}
        })
        if(!user)
            return res.json({msg:"user doesnt exist"})
        const validpass = await bcrypt.compare(password,user.password)
        if(!validpass)
            return res.status(401).json({msg : "invalid password"})
        const token = jwt.sign({userid : user.id}, jwtsecret)
        return res.json({
            msg : "login successful",
            token : token
        })
    }
    catch (err) {
        return res.json({
            msg : "error",
            error: err
        })
    }
})
// Protected routes

//post the blog
app.post("/post-blog", authenticateToken, async(req,res)=>{
    const {title,description} = req.body
    const user = req.user
    try{
        const posts = await prisma.posts.create({
            data: {
                title: title,
                description: description,
                authorId: user.userid
            }
        })
        return res.json({
            msg: "Post created successfully",
            data: posts
        })
    }
    catch(e) {
        return res.json({
            msg:"error creating the post",
            error: e
        })
    }
})
// Get all posts with pagination
app.get("/posts", async (req, res) => {
    const { page = 1, limit = 10, authorId } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const whereClause = authorId ? { authorId } : {};
        
        const posts = await prisma.posts.findMany({
            where: whereClause,
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                },
                _count: {
                    select: { comments: true, like: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: parseInt(skip),
            take: parseInt(limit)
        });

        const totalPosts = await prisma.posts.count({ where: whereClause });
        
        return res.json({
            msg: "Posts retrieved successfully",
            data: posts,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalPosts,
                totalPages: Math.ceil(totalPosts / limit)
            }
        });
    } catch (e) {
        return res.status(500).json({
            msg: "Error fetching posts",
            error: e.message
        });
    }
});

// Get single post by ID
app.get("/posts/:id", async (req, res) => {
    const postId = req.params.id;
    
    try {
        const post = await prisma.posts.findUnique({
            where: { id: postId },
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                },
                comments: {
                    include: {
                        author: {
                            select: { id: true, gmail: true, Name: true }
                        }
                    },
                    orderBy: { createdAt: 'desc' }
                },
                _count: {
                    select: { comments: true, like: true }
                }
            }
        });

        if (!post) {
            return res.status(404).json({ msg: "Post not found" });
        }

        return res.json({
            msg: "Post retrieved successfully",
            data: post
        });
    } catch (e) {
        return res.status(500).json({
            msg: "Error fetching post",
            error: e.message
        });
    }
});

// Get user's own posts
app.get("/my-posts", authenticateToken, async (req, res) => {
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const posts = await prisma.posts.findMany({
            where: { authorId: req.user.userid },
            include: {
                _count: {
                    select: { comments: true, like: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: parseInt(skip),
            take: parseInt(limit)
        });

        const totalPosts = await prisma.posts.count({
            where: { authorId: req.user.userid }
        });
        
        return res.json({
            msg: "Your posts retrieved successfully",
            data: posts,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalPosts,
                totalPages: Math.ceil(totalPosts / limit)
            }
        });
    } catch (e) {
        return res.status(500).json({
            msg: "Error fetching your posts",
            error: e.message
        });
    }
});

//update blog
app.put("/update-blog/:id", authenticateToken, async (req, res) => {
    const { title, description } = req.body;
    const postId = req.params.id;
    try { 
        const existingPost = await prisma.posts.findUnique({
            where: { id: postId }
        });
        if (!existingPost) 
            return res.status(404).json({ msg: "Post not found" });
        if (existingPost.authorId !== req.user.userid) 
            return res.status(403).json({ msg: "You can only update your own posts" });
        const updateBlog = await prisma.posts.update({
            where: {
                id: postId
            },
            data: {
                title: title,
                description: description
            }
        });
        
        return res.json({
            msg: "Updated the blog successfully",
            data: updateBlog
        });
    }
    catch (e) {
        return res.status(500).json({
            msg: "Error updating blog",
            error: e.message
        });
    }
});
//delete blog
app.delete("/delete-blogs/:id",authenticateToken,async(req,res)=>{
    const postId = req.params.id
    try{ 
        const postToBeDeleted = await prisma.posts.findUnique({
            where : { id: postId }
        })
        if(!postToBeDeleted){
            return res.json({
                msg : " post do not exist"
            })
        }
        if(postToBeDeleted.authorId !== req.user.userid){
            return res.json({
                msg : "You can only delete your own posts"
            })
        }
        const deletedPost = await prisma.posts.delete({
            where : {
                id : postId 
            },
        })
        return res.json({
            deletedPost
        })
    }
    catch (e) {
         return res.status(500).json({
            msg: "Error deleting blog",
            error: e.message
        });
    }
})

/*
routes for the comments 
*/

// posting a comment for the post
app.post("/post-comment/:id", authenticateToken, async (req,res)=> {
    const {content} = req.body
    const postId = req.params.id
    try {
        const post = await prisma.posts.findUnique({
            where : { id: postId }
        })
        if(!post){
            return res.json({
                msg:"post is not present"
            })
        }
        const comment = await prisma.comments.create({
            data : {
                content : content,
                postId : postId,
                authorId : req.user.userid
            }
        })
        return res.status(200).json({
            message : "comment done succesfully",
            data : comment
        })
    }
    catch (error) {
        return res.status(400).json({
            "error" : error
        })
    }
})

app.delete("/delete-comment/:id",authenticateToken,async (req,res)=>{
    const commentId = req.params.id
    try { 
        const commentToBeDeleted = await prisma.comments.findUnique({
            where: { id: commentId }
        })
        if (!commentToBeDeleted) {
            return res.status(404).json({
                msg: "Comment not found"
            })
        }
        
        if (commentToBeDeleted.authorId !== req.user.userid) {
            return res.status(403).json({
                msg: "You can only delete your own comments"
            })
        }
        const deletedComment = await prisma.comments.delete({
            where: {
                id: commentId
            }
        })
        return res.json({
            msg: "Comment deleted successfully",
            data: deletedComment
        })
    }
    catch (error) {
        return res.status(500).json({
            msg: "Error deleting comment",
            error: error.message
        })
    }
})

// Get comments for a specific post
app.get("/posts/:id/comments", async (req, res) => {
    const postId = req.params.id;
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const post = await prisma.posts.findUnique({
            where: { id: postId }
        });
        
        if (!post) {
            return res.status(404).json({ msg: "Post not found" });
        }
        
        const comments = await prisma.comments.findMany({
            where: { postId },
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: parseInt(skip),
            take: parseInt(limit)
        });

        const totalComments = await prisma.comments.count({
            where: { postId }
        });
        
        return res.json({
            msg: "Comments retrieved successfully",
            data: comments,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalComments,
                totalPages: Math.ceil(totalComments / limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching comments",
            error: error.message
        });
    }
});

// Update comment
app.put("/update-comment/:id", authenticateToken, async (req, res) => {
    const commentId = req.params.id;
    const { content } = req.body;
    
    try {
        const commentToUpdate = await prisma.comments.findUnique({
            where: { id: commentId }
        });
        
        if (!commentToUpdate) {
            return res.status(404).json({ msg: "Comment not found" });
        }
        
        if (commentToUpdate.authorId !== req.user.userid) {
            return res.status(403).json({ msg: "You can only update your own comments" });
        }
        
        const updatedComment = await prisma.comments.update({
            where: { id: commentId },
            data: { content },
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                }
            }
        });
        
        return res.json({
            msg: "Comment updated successfully",
            data: updatedComment
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error updating comment",
            error: error.message
        });
    }
});

/*
Routes for the like system
*/

// Like or unlike a post
app.post("/posts/:id/like", authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const userId = req.user.userid;
    
    try {
        const post = await prisma.posts.findUnique({
            where: { id: postId }
        });
        
        if (!post) {
            return res.status(404).json({ msg: "Post not found" });
        }
        
        // Check if user already liked this post
        const existingLike = await prisma.like.findUnique({
            where: {
                postId_userId: {
                    postId: postId,
                    userId: userId
                }
            }
        });
        
        if (existingLike) {
            // Unlike the post
            await prisma.like.delete({
                where: { id: existingLike.id }
            });
            
            const likesCount = await prisma.like.count({
                where: { postId }
            });
            
            return res.json({
                msg: "Post unliked successfully",
                liked: false,
                likesCount
            });
        } else {
            // Like the post
            await prisma.like.create({
                data: {
                    postId: postId,
                    userId: userId
                }
            }); 
            
            const likesCount = await prisma.like.count({
                where: { postId }
            });
            
            return res.json({
                msg: "Post liked successfully",
                liked: true,
                likesCount
            });
        }
    } catch (error) {
        return res.status(500).json({
            msg: "Error processing like",
            error: error.message
        });
    }
});

// Get like status for a post
app.get("/posts/:id/like-status", authenticateToken, async (req, res) => {
    const postId = req.params.id;
    const userId = req.user.userid;
    
    try {
        const post = await prisma.posts.findUnique({
            where: { id: postId }
        });
        
        if (!post) {
            return res.status(404).json({ msg: "Post not found" });
        }
        
        const existingLike = await prisma.like.findUnique({
            where: {
                postId_userId: {
                    postId: postId,
                    userId: userId
                }
            }
        });
        
        const likesCount = await prisma.like.count({
            where: { postId }
        });
        
        return res.json({
            msg: "Like status retrieved successfully",
            liked: !!existingLike,
            likesCount
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching like status",
            error: error.message
        });
    }
});

// Get users who liked a post
app.get("/posts/:id/likes", async (req, res) => {
    const postId = req.params.id;
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const post = await prisma.posts.findUnique({
            where: { id: postId }
        });
        
        if (!post) {
            return res.status(404).json({ msg: "Post not found" });
        }
        
        const likes = await prisma.like.findMany({
            where: { postId },
            include: {
                user: {
                    select: { id: true, gmail: true, Name: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: parseInt(skip),
            take: parseInt(limit)
        });
        
        const totalLikes = await prisma.like.count({
            where: { postId }
        });
        
        return res.json({
            msg: "Likes retrieved successfully",
            data: likes,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalLikes,
                totalPages: Math.ceil(totalLikes / limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching likes",
            error: error.message
        });
    }
});

app.get("/profile", authenticateToken, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userid },
            select: { 
                id: true, 
                gmail: true, 
                Name: true,
                createdAt: true,
                _count: {
                    select: {
                        posts: true,
                        comments: true,
                        like: true
                    }
                }
            }
        })
        
        if (!user) {
            return res.status(404).json({ msg: "User not found" })
        }
        
        res.json({
            msg: "Profile retrieved successfully",
            user: user
        })
    } catch (err) {
        res.status(500).json({
            msg: "Error retrieving profile",
            error: err
        })
    }
})

// Update user profile
app.put("/profile", authenticateToken, async (req, res) => {
    const { Name, currentPassword, newPassword } = req.body;
    
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userid }
        });
        
        if (!user) {
            return res.status(404).json({ msg: "User not found" });
        }
        
        const updateData = {};
        
        // Update name if provided
        if (Name !== undefined) {
            updateData.Name = Name;
        }
        
        // Update password if provided
        if (newPassword && currentPassword) {
            const validCurrentPassword = await bcrypt.compare(currentPassword, user.password);
            if (!validCurrentPassword) {
                return res.status(400).json({ msg: "Current password is incorrect" });
            }
            updateData.password = await bcrypt.hash(newPassword, 10);
        }
        
        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({ msg: "No valid fields to update" });
        }
        
        const updatedUser = await prisma.user.update({
            where: { id: req.user.userid },
            data: updateData,
            select: {
                id: true,
                gmail: true,
                Name: true,
                updatedAt: true
            }
        });
        
        return res.json({
            msg: "Profile updated successfully",
            user: updatedUser
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error updating profile",
            error: error.message
        });
    }
})

// Get user statistics and activity
app.get("/profile/stats", authenticateToken, async (req, res) => {
    try {
        const stats = await prisma.user.findUnique({
            where: { id: req.user.userid },
            include: {
                _count: {
                    select: {
                        posts: true,
                        comments: true,
                        like: true
                    }
                }
            }
        });
        
        if (!stats) {
            return res.status(404).json({ msg: "User not found" });
        }
        
        // Get recent activity
        const recentPosts = await prisma.posts.findMany({
            where: { authorId: req.user.userid },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: {
                id: true,
                title: true,
                createdAt: true,
                _count: {
                    select: { comments: true, like: true }
                }
            }
        });
        
        const recentComments = await prisma.comments.findMany({
            where: { authorId: req.user.userid },
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
                post: {
                    select: { id: true, title: true }
                }
            }
        });
        
        return res.json({
            msg: "User statistics retrieved successfully",
            data: {
                counts: stats._count,
                recentPosts,
                recentComments,
                joinedAt: stats.createdAt
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching user statistics",
            error: error.message
        });
    }
})

/*
Search and filtering routes
*/

// Search posts by title or content
app.get("/search/posts", async (req, res) => {
    const { q, authorId, page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (page - 1) * limit;
    
    if (!q) {
        return res.status(400).json({ msg: "Search query 'q' is required" });
    }
    
    try {
        const whereClause = {
            AND: [
                {
                    OR: [
                        { title: { contains: q, mode: 'insensitive' } },
                        { description: { contains: q, mode: 'insensitive' } }
                    ]
                }
            ]
        };
        
        if (authorId) {
            whereClause.AND.push({ authorId });
        }
        
        const orderBy = {};
        orderBy[sortBy] = sortOrder;
        
        const posts = await prisma.posts.findMany({
            where: whereClause,
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                },
                _count: {
                    select: { comments: true, like: true }
                }
            },
            orderBy,
            skip: parseInt(skip),
            take: parseInt(limit)
        });
        
        const totalPosts = await prisma.posts.count({ where: whereClause });
        
        return res.json({
            msg: "Search results retrieved successfully",
            data: posts,
            searchQuery: q,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalPosts,
                totalPages: Math.ceil(totalPosts / limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error performing search",
            error: error.message
        });
    }
});

// Get trending posts (most liked in recent time)
app.get("/posts/trending", async (req, res) => {
    const { days = 7, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - parseInt(days));
        
        const trendingPosts = await prisma.posts.findMany({
            where: {
                createdAt: {
                    gte: dateThreshold
                }
            },
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                },
                _count: {
                    select: { comments: true, like: true }
                }
            },
            orderBy: [
                { like: { _count: 'desc' } },
                { comments: { _count: 'desc' } },
                { createdAt: 'desc' }
            ],
            skip: parseInt(skip),
            take: parseInt(limit)
        });
        
        return res.json({
            msg: "Trending posts retrieved successfully",
            data: trendingPosts,
            timeframe: `${days} days`,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching trending posts",
            error: error.message
        });
    }
});

// Get posts by specific user (public route)
app.get("/users/:userId/posts", async (req, res) => {
    const { userId } = req.params;
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;
    
    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, gmail: true, Name: true }
        });
        
        if (!user) {
            return res.status(404).json({ msg: "User not found" });
        }
        
        const posts = await prisma.posts.findMany({
            where: { authorId: userId },
            include: {
                author: {
                    select: { id: true, gmail: true, Name: true }
                },
                _count: {
                    select: { comments: true, like: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: parseInt(skip),
            take: parseInt(limit)
        });
        
        const totalPosts = await prisma.posts.count({
            where: { authorId: userId }
        });
        
        return res.json({
            msg: "User posts retrieved successfully",
            user,
            data: posts,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalPosts,
                totalPages: Math.ceil(totalPosts / limit)
            }
        });
    } catch (error) {
        return res.status(500).json({
            msg: "Error fetching user posts",
            error: error.message
        });
    }
});

app.get("/dashboard", authenticateToken, (req, res) => {
    res.json({
        msg: "Welcome to your dashboard!",
        userId: req.user.userid
    })
})

// Health check endpoint
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "OK",
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// 404 handler - must be placed after all routes
app.use('*', (req, res) => {
    res.status(404).json({
        msg: "Route not found",
        path: req.originalUrl,
        method: req.method
    });
});

// Global error handler - must be placed at the end
app.use((err, req, res, next) => {
    console.error('Error occurred:', err);
    
    // Handle Prisma errors
    if (err.code === 'P2002') {
        return res.status(400).json({
            msg: "Duplicate entry error",
            error: "A record with this information already exists"
        });
    }
    
    if (err.code === 'P2025') {
        return res.status(404).json({
            msg: "Record not found",
            error: "The requested resource could not be found"
        });
    }
    
    // Handle JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            msg: "Invalid token",
            error: "Authentication failed"
        });
    }
    
    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            msg: "Token expired",
            error: "Please log in again"
        });
    }
    
    // Handle validation errors
    if (err.name === 'ValidationError') {
        return res.status(400).json({
            msg: "Validation error",
            error: err.message
        });
    }
    
    // Default error response
    res.status(err.status || 500).json({
        msg: "Internal server error",
        error: process.env.NODE_ENV === 'development' ? err.message : "Something went wrong"
    });
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nReceived SIGINT. Graceful shutdown...');
    await prisma.$disconnect();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('Received SIGTERM. Graceful shutdown...');
    await prisma.$disconnect();
    process.exit(0);
});

app.listen(port, () => {
    console.log(`🚀 Server started successfully on port ${port}`);
    console.log(`📡 API endpoints available at http://localhost:${port}`);
    console.log(`🔍 Health check: http://localhost:${port}/health`);
    console.log(`📊 Dashboard: http://localhost:${port}/dashboard`);
})