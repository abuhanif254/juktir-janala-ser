const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;

// Middleware
const corsOptions = {
    origin: [
        'http://localhost:5173', 
        'http://localhost:5174',
        'https://juktir-janala-ser.vercel.app/',
       'https://exquisite-stardust-158eed.netlify.app/'
        // পরবর্তীতে এখানে netlify এর লাইভ লিঙ্ক এড করতে হবে
    ],
    credentials: true,
    optionSuccessStatus: 200,
}; 

app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

// MongoDB Connection String
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.ir81vqb.mongodb.net/?appName=Cluster0`;

// Create a MongoClient
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

// --- Custom Middlewares ---
const logger = (req, res, next) => {
    console.log('log: info', req.method, req.url);
    next();
}

const verifyToken = (req, res, next) => {
    const token = req.cookies?.token;
    if (!token) {
        return res.status(401).send({ message: 'unauthorized access' })
    }
    jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).send({ message: 'unauthorized access' })
        }
        req.user = decoded;
        next();
    })
}

async function run() {
  try {
    // Connect to MongoDB
    // await client.connect(); 

    // Database Collections
    const blogCollection = client.db('juktirJanalaDB').collection('blogs');

    // --- Auth related API (JWT) ---
    app.post('/jwt', async (req, res) => {
        const user = req.body;
        console.log('Creating Token for:', user);
        const token = jwt.sign(user, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '1h' });
        
        res
        .cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production', 
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
        })
        .send({ success: true });
    });

    app.post('/logout', async (req, res) => {
        res
        .clearCookie('token', {
            maxAge: 0,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
        })
        .send({ success: true })
    })

    // --- Blog Services/API Routes ---

    // 1. Create a New Blog (Protected Route)
    app.post('/blogs', verifyToken, async (req, res) => {
        const blog = req.body;
        blog.postedDate = new Date(); 
        console.log("New Blog Data Received:", blog);
        const result = await blogCollection.insertOne(blog);
        res.send(result);
    });

    // 2. Get All Blogs (Public)
    app.get('/blogs', async(req, res) => {
        const result = await blogCollection.find().toArray();
        res.send(result);
    });

    // 3. Get Single Blog by ID (Public)
    app.get('/blogs/:id', async(req, res) => {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };
        const result = await blogCollection.findOne(query);
        res.send(result);
    })

    // 4. Get Blogs by Specific User Email (Protected) - [নতুন যুক্ত করা হয়েছে]
    app.get('/my-blogs', verifyToken, async (req, res) => {
        const email = req.query.email;
        // টোকেনের মালিক আর যে ইমেইল দিয়ে ডাটা খুঁজছে তারা একই কিনা চেক
        if (req.user.email !== email) {
            return res.status(403).send({ message: 'forbidden access' });
        }
        const query = { authorEmail: email };
        const result = await blogCollection.find(query).toArray();
        res.send(result);
    });

    // 5. Delete a Blog (Protected) - [নতুন যুক্ত করা হয়েছে]
    app.delete('/blogs/:id', verifyToken, async (req, res) => {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };
        const result = await blogCollection.deleteOne(query);
        res.send(result);
    });

    // 6. Update a Blog (Protected) - [নতুন যুক্ত করা হয়েছে]
    app.put('/blogs/:id', verifyToken, async (req, res) => {
        const id = req.params.id;
        const filter = { _id: new ObjectId(id) };
        const options = { upsert: true };
        const updatedBlog = req.body;

        const blog = {
            $set: {
                title: updatedBlog.title,
                image_url: updatedBlog.image_url,
                category: updatedBlog.category,
                short_description: updatedBlog.short_description,
                long_description: updatedBlog.long_description,
            }
        }

        const result = await blogCollection.updateOne(filter, blog, options);
        res.send(result);
    });

    // Ping to confirm connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('Juktir Janala Server is Running')
})

app.listen(port, () => {
  console.log(`Server is running on port: ${port}`)
})