require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();
const app = express();

// Middleware
app.use(cors()); // Enable Cross-Origin Resource Sharing
app.use(express.json()); // To parse JSON bodies

// --- Routes ---

// Basic route to check if the server is running
app.get('/', (req, res) => {
  res.send('PixelForge Backend is running!');
});

// Register User
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, country } = req.body;

    if (!email || !password) {
      return res.status(400).send('El. paštas ir slaptažodis yra privalomi');
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).send('Vartotojas su tokiu el. paštu jau egzistuoja');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        country,
      },
    });

    // Do not send the password back
    const { password: _, ...userWithoutPassword } = user;
    res.status(201).json(userWithoutPassword);

  } catch (error) {
    console.error('Registracijos klaida:', error);
    res.status(500).send('Vidinė serverio klaida');
  }
});

// Create Collection
app.post('/api/collections', async (req, res) => {
    try {
        const { name, userId, clientName, clientEmail } = req.body;

        // TODO: Implement real authentication. Getting userId from the body is insecure.
        if (!userId) {
            return res.status(401).send('Autentifikacija yra privaloma');
        }

        if (!name) {
            return res.status(400).send('Kolekcijos pavadinimas yra privalomas');
        }

        // Use a transaction to ensure both operations succeed or fail together.
        const newCollection = await prisma.$transaction(async (tx) => {
            // 1. Create the new collection
            const collection = await tx.collection.create({
                data: {
                    name,
                    userId,
                    clientName,
                    clientEmail,
                    status: 'DRAFT', // Default status
                },
            });

            // 2. Increment the user's collectionsCreatedCount
            await tx.user.update({
                where: { id: userId },
                data: {
                    collectionsCreatedCount: {
                        increment: 1,
                    },
                },
            });

            return collection;
        });

        res.status(201).json(newCollection);

    } catch (error) {
        console.error('Kolekcijos kūrimo klaida:', error);
        // Handle cases where the user might not exist (e.g., from a foreign key constraint failure)
        if (error.code === 'P2003' || (error.message && error.message.includes('Foreign key constraint failed'))) {
            return res.status(404).send('Nurodytas vartotojas neegzistuoja');
        }
        res.status(500).send('Vidinė serverio klaida');
    }
});


// --- Server Start ---

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});