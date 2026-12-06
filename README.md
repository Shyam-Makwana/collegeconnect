# College Connect

A full stack web app for keeping track of a college's alumni. You can add, view, edit and delete alumni records from a simple dashboard.

## What it does

- Lists all alumni in a table on the home page.
- Adds a new alumnus with name, username and email.
- Shows, edits or deletes any record.

The React frontend talks to a Spring Boot REST API, which stores the data in MySQL.

| Method | Endpoint | Action |
|---|---|---|
| GET | `/users` | List everyone |
| GET | `/user/{id}` | Get one record |
| POST | `/user` | Add a record |
| PUT | `/user/{id}` | Update a record |
| DELETE | `/user/{id}` | Delete a record |

## How to run it

You need Java 20 or newer, Node.js and MySQL.

1. **Database.** Create a MySQL database named `fullstack`. Set your own MySQL username and password in `backend/src/main/resources/application.properties`. The tables are created on first run.
2. **Backend** (runs on port 8080):
   ```bash
   cd backend
   ./mvnw spring-boot:run
   ```
3. **Frontend** (runs on port 3000):
   ```bash
   cd frontend
   npm install
   npm start
   ```
4. Open http://localhost:3000.

## Tech used

React, React Router, Axios, Bootstrap, Spring Boot 3, Spring Data JPA, MySQL, Maven
