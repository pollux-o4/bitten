// Package site는 참가자 화면 묶음(apps/web `build:guest` 결과)을 내보낸다(SHARE-002 4항, ADR-0022).
// 시작할 때 폴더를 한 번 읽어 경로 → 내용 표를 고정하고, 요청은 그 표와 정확히 같은 경로만 답한다.
// 요청마다 파일 시스템을 보지 않으므로 폴더 탈출·심볼릭 링크·나중에 놓인 파일이 닿을 길이 없다.
package site

import (
	"errors"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// Index는 참가자 묶음의 첫 화면 파일 이름(apps/web vite.guest.config.ts 입력과 짝).
const Index = "guest.html"

// csp는 같은 출처만 허용한다. 스타일 속성 바인딩 때문에 style만 inline 허용.
const csp = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
	"connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"

type file struct {
	body      []byte
	ctype     string
	immutable bool
}

// Site는 고정된 경로 표다. 만든 뒤 바뀌지 않아 동시 요청에 안전하다.
type Site struct{ files map[string]file }

// Load는 dir 아래 일반 파일만 읽는다. 숨김 파일·소스맵·링크는 넣지 않고, 첫 화면이 없으면 실패한다.
func Load(dir string) (*Site, error) {
	files := map[string]file{}
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil || !d.Type().IsRegular() {
			return err
		}
		name := d.Name()
		if strings.HasPrefix(name, ".") || strings.HasSuffix(name, ".map") {
			return nil
		}
		rel, err := filepath.Rel(dir, p)
		if err != nil {
			return err
		}
		body, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		key := "/" + filepath.ToSlash(rel)
		ctype := mime.TypeByExtension(path.Ext(name))
		if ctype == "" {
			ctype = "application/octet-stream"
		}
		files[key] = file{body: body, ctype: ctype, immutable: strings.HasPrefix(key, "/assets/")}
		return nil
	})
	if err != nil {
		return nil, err
	}
	if _, ok := files["/"+Index]; !ok {
		return nil, errors.New("참가자 화면 묶음에 " + Index + " 없음(pnpm --filter @bitten/web build:guest)")
	}
	return &Site{files: files}, nil
}

func (s *Site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	p := r.URL.Path
	if p == "/" {
		p = "/" + Index
	}
	f, ok := s.files[p]
	if !ok {
		http.NotFound(w, r)
		return
	}
	h := w.Header()
	h.Set("Content-Type", f.ctype)
	h.Set("Content-Security-Policy", csp)
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer") // 초대 코드가 담긴 주소를 밖으로 보내지 않는다
	if f.immutable {
		h.Set("Cache-Control", "public, max-age=31536000, immutable") // 파일 이름에 내용 해시
	} else {
		h.Set("Cache-Control", "no-cache")
	}
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(f.body)
}
