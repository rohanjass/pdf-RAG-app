import { Worker } from 'bullmq';

import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";
import { Document } from "@langchain/core/documents";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { CharacterTextSplitter } from "@langchain/textsplitters";
import { OllamaEmbeddings } from '@langchain/ollama';
// import { OllamaEmbeddings } from "@langchain/community/embeddings/ollama";

const worker = new Worker('file-upload-queue', async (job) => {
    const data = typeof job.data === 'string' ? JSON.parse(job.data) : job.data;
    console.log('📄 Processing job:', {
        id: job.id,
        filename: data.filename,
        path: data.path
    });
    const loader = new PDFLoader(data.path);
    const docs = await loader.load();
    const embeddings = new OllamaEmbeddings({
        model: "nomic-embed-text",
        baseUrl: "http://localhost:11434", 
    });

    const vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
        url: "http://localhost:6333", // Add your Qdrant URL
        collectionName: "pdf-documents",
    });
    await vectorStore.addDocuments(docs);
    console.log('all docs are added to vector store')
}, { 
    concurrency: 100, connection: {
        host: 'localhost',
        port: 6379
    }
});