.PHONY: setup dev build start test typecheck

setup: ; npm run setup
dev: ; npm run dev
build: ; npm run build
start: build ; npm start
test: ; npm test
typecheck: ; npm run typecheck
