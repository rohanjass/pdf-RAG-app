import express from 'express';
import cors from 'cors'
import multer from 'multer';
import { Queue } from 'bullmq';
import { OllamaEmbeddings } from '@langchain/ollama';
import { QdrantVectorStore } from "@langchain/qdrant";
import { ChatGroq } from "@langchain/groq";
import dotenv from "dotenv";
dotenv.config();


const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: 'llama3-8b-8192' // Free and fast model
})

const queue = new Queue('file-upload-queue', {
    connection: {
        host: 'localhost',
        port: 6379
    }
})

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/')
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
        cb(null, `${uniqueSuffix}-${file.originalname}`)
    }
})

const app = express();
const upload = multer({ storage })
app.use(cors());
app.get('/', (req, res) => {
    return res.json({ name: 'rohan' });
})
app.post('/upload/pdf', upload.single('pdf'), async (req, res) => {
    await queue.add('file-ready', JSON.stringify({
        filename: req.file.originalname,
        destination: req.file.destination,
        path: req.file.path,
    }));
    return res.json({ message: 'uploaded' })
})

app.get('/chat', async (req, res) => {
    const userQuery = req.query.message;

    const embeddings = new OllamaEmbeddings({
        model: "nomic-embed-text",
        baseUrl: "http://localhost:11434",
    });



    const vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
        url: "http://localhost:6333", // Add your Qdrant URL
        collectionName: "pdf-documents",
    });

    const ret = vectorStore.asRetriever({
        k: 2,
    });
    const result = await ret.invoke(userQuery);
    const SYSTEM_PROMPT = `
    you are helpful AI Assistant who answers the user query based on the available context form PDF file.
    Context:
    ${JSON.stringify(result)} 
    `;
    const chatResult = await llm.invoke([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userQuery },
    ]);

    return res.json({ 
        message: chatResult.content, 
        docs: result 
    });
})

app.get('/download', (req, res) => {
    const filePath = req.query.file_path;
    
    if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'File not found' });
    }
    
    const filename = path.basename(filePath).split('-').slice(2).join('-');
    res.download(filePath, filename);
});

app.listen(8000, () => {
  console.log("Server started on PORT: 8000");
});
