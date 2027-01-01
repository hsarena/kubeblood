# Always build the `kb` binary (plus a `kubeblood` copy for the test harness).
.PHONY: all kb check test clean

all: kb

kb:
	blood build -o kb
	cp kb kubeblood

check:
	blood pkg fetch
	blood check
	blood lint kubeblood
	blood test

test: kb
	blood test
	node tests/terminal.cjs

clean:
	rm -f kb kubeblood
