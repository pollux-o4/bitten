// bitten 게스트 노드(SHARE-002 보호 모드, ADR-0017): 게스트 전용 tailnet에 노드 하나로 붙어
// 참가자 화면 묶음을 내보내고 참여자 경로만 이 PC의 host로 중계한다. 다른 포트·기기에는 닿지 않는다.
// 기기 값은 모두 환경 변수(CFG-001): 인증 키·상태 폴더·host 주소·참가자 화면 묶음 폴더.
package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"time"

	"bitten.app/guest-node/internal/relay"
	"bitten.app/guest-node/internal/site"
	"tailscale.com/tsnet"
)

func env(key string) string {
	v := os.Getenv(key)
	if v == "" {
		log.Fatalf("%s 없음", key)
	}
	return v
}

// hostname은 host가 넘긴 이 PC 이름(친구 화면 "○○님의 PC"). 따로 띄울 때는 bitten.
func hostname() string {
	if v := os.Getenv("BITTEN_GUEST_HOSTNAME"); v != "" {
		return v
	}
	return "bitten"
}

func main() {
	upstream, err := url.Parse(env("BITTEN_HOST_URL"))
	if err != nil {
		log.Fatal(err)
	}
	web, err := site.Load(env("BITTEN_GUEST_WEB_DIR"))
	if err != nil {
		log.Fatal(err)
	}
	srv := &tsnet.Server{
		Hostname: hostname(),
		AuthKey:  env("BITTEN_GUEST_AUTHKEY"),
		Dir:      env("BITTEN_GUEST_STATE_DIR"),
		Logf:     func(string, ...any) {},
	}
	defer func() { _ = srv.Close() }()
	st, err := srv.Up(context.Background())
	if err != nil {
		log.Fatal(err)
	}
	if len(st.CertDomains) == 0 {
		log.Fatal("게스트 tailnet에 HTTPS 인증서가 꺼져 있음(MagicDNS·HTTPS Certificates)")
	}
	// HTTPS 한 포트만 연다. 인증서는 tailnet이 발급한다.
	ln, err := srv.ListenTLS("tcp", ":443")
	if err != nil {
		log.Fatal(err)
	}
	// host가 읽는 줄(apps/host guest-node.ts URL_LINE과 짝): 친구용 주소.
	fmt.Printf("url https://%s\n", st.CertDomains[0])
	s := &http.Server{Handler: relay.Guest(upstream, web), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(s.Serve(ln))
}
