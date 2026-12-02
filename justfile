# Start the dev server at http://localhost:4321 (runs in the foreground)
run:
    npm run dev

# Check the path arithmetic
test:
    node test.js

# Build the static site into dist/
build:
    npm run build

default:
    @just --list
